import crypto from 'crypto';
import mongoose from 'mongoose';
import { AppError, ERROR_CODES, BUSINESS_CONFIG } from '@borrowloop/shared';
import Community from '../../models/Community.js';
import Membership from '../../models/Membership.js';
import Block from '../../models/Block.js';
import { Item, Booking } from '@borrowloop/server-core';
import { handleCommunityMembershipLoss, formatItemResponse } from '../items/itemService.js';

/**
 * Calculates human-readable distance bands to preserve location privacy.
 * @param {number} distanceMeters
 * @returns {string} e.g. "< 1 km", "~2 km", "~5 km"
 */
export function formatDistanceBand(distanceMeters) {
  const km = distanceMeters / 1000;
  if (km < 1) return '< 1 km';
  if (km <= 2) return '~2 km';
  if (km <= 5) return '~5 km';
  if (km <= 10) return '~10 km';
  return `~${Math.round(km)} km`;
}

/**
 * Generates an 8+ character random alphanumeric invite code.
 */
export function generateInviteCode(length = BUSINESS_CONFIG.COMMUNITY_INVITE_CODE_LENGTH) {
  return crypto.randomBytes(length).toString('base64url').slice(0, length).toUpperCase();
}

/**
 * Escapes regex special characters to prevent ReDoS / injection in text searches.
 */
export function escapeRegex(text) {
  return text.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
}

/**
 * Executes a callback within a MongoDB transaction, automatically retrying on WriteConflict
 * (TransientTransactionError) under high concurrency.
 */
export async function runInTransaction(workFn, maxRetries = 30) {
  let attempts = 0;
  while (attempts < maxRetries) {
    attempts++;
    const session = await mongoose.startSession();
    try {
      let result;
      await session.withTransaction(async () => {
        result = await workFn(session);
      });
      return result;
    } catch (err) {
      const isTransient =
        err.hasErrorLabel?.('TransientTransactionError') ||
        err.errorLabels?.includes?.('TransientTransactionError') ||
        err.message?.includes('Write conflict') ||
        err.message?.includes('WriteConflict') ||
        err.message?.includes('catalog changes') ||
        err.code === 112;
      if (isTransient && attempts < maxRetries) {
        await new Promise((resolve) => setTimeout(resolve, Math.floor(Math.random() * 80 + 20)));
        continue;
      }
      throw err;
    } finally {
      await session.endSession();
    }
  }
}
export function notifyCommunityOwner(_ownerId, _communityId, _requesterId) {
  // Stuffed for Phase 6 Notification service
}

async function getActiveItemCountsByCommunityIds(communityIds) {
  if (!communityIds || communityIds.length === 0) return new Map();
  const rows = await Item.aggregate([
    { $match: { status: 'active', communityIds: { $in: communityIds } } },
    { $unwind: '$communityIds' },
    { $match: { communityIds: { $in: communityIds } } },
    { $group: { _id: '$communityIds', count: { $sum: 1 } } },
  ]);
  return new Map(rows.map((r) => [r._id.toString(), r.count]));
}

function buildCommunitySummary(comm, { userMembership, userId, itemCountMap, distanceBand }) {
  const idStr = comm._id.toString();
  return {
    _id: comm._id,
    id: comm._id,
    name: comm.name,
    slug: comm.slug,
    category: comm.category || 'Neighborhood',
    coverImageUrl: comm.coverImageUrl || '',
    city: comm.city,
    locality: comm.locality || '',
    type: comm.type,
    membershipApproval:
      comm.membershipApproval || (comm.type === 'private' ? 'admin_approval' : 'auto'),
    memberCount: comm.memberCount,
    itemCount: itemCountMap.get(idStr) || 0,
    ...(distanceBand ? { distanceBand } : {}),
    membershipStatus: userMembership ? userMembership.status : 'none',
    userRole: userMembership?.role || null,
    isOwner: Boolean(userId && comm.ownerId && comm.ownerId.toString() === userId.toString()),
    createdAt: comm.createdAt,
  };
}

/**
 * Searches for communities nearby within radius using MongoDB $nearSphere.
 * Enforces privacy: private communities only show name, city, member count to outsiders.
 */
export async function getNearbyCommunities({ lat, lng, radius = 10000, userId }) {
  const communities = await Community.find({
    status: 'active',
    location: {
      $nearSphere: {
        $geometry: {
          type: 'Point',
          coordinates: [lng, lat],
        },
        $maxDistance: Math.min(radius, 50000), // Max 50km
      },
    },
  })
    .limit(BUSINESS_CONFIG.MAX_NEARBY_COMMUNITIES)
    .lean();

  if (communities.length === 0) return [];

  // One single query to check current user's membership status and active item counts
  const communityIds = communities.map((c) => c._id);
  let userMembershipsMap = new Map();
  const [memberships, itemCountMap] = await Promise.all([
    userId
      ? Membership.find({
          userId,
          communityId: { $in: communityIds },
        }).lean()
      : Promise.resolve([]),
    getActiveItemCountsByCommunityIds(communityIds),
  ]);
  if (userId) {
    userMembershipsMap = new Map(memberships.map((m) => [m.communityId.toString(), m]));
  }

  // Calculate distance bands & apply privacy filtering
  return communities.map((comm) => {
    const commLng = comm.location.coordinates[0];
    const commLat = comm.location.coordinates[1];

    // Haversine distance in meters
    const R = 6371e3;
    const phi1 = (lat * Math.PI) / 180;
    const phi2 = (commLat * Math.PI) / 180;
    const deltaPhi = ((commLat - lat) * Math.PI) / 180;
    const deltaLambda = ((commLng - lng) * Math.PI) / 180;
    const a =
      Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
      Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distMeters = R * c;

    const userMembership = userMembershipsMap.get(comm._id.toString());
    const isMember = userMembership && userMembership.status === 'active';

    const basePayload = buildCommunitySummary(comm, {
      userMembership,
      userId,
      itemCountMap,
      distanceBand: formatDistanceBand(distMeters),
    });

    // Private community outsiders do not see description or exact location
    if (comm.type === 'private' && !isMember) {
      return basePayload;
    }

    return {
      ...basePayload,
      description: comm.description,
      location: {
        type: 'Point',
        coordinates: [Math.round(commLng * 100) / 100, Math.round(commLat * 100) / 100],
      },
    };
  });
}

/**
 * Fetches all active communities where the user is an active member.
 */
export async function getMyCommunities(userId) {
  const memberships = await Membership.find({ userId, status: 'active' }).lean();
  if (memberships.length === 0) return [];

  const communityIds = memberships.map((m) => m.communityId);
  const membershipByCommId = new Map(memberships.map((m) => [m.communityId.toString(), m]));
  const [communities, itemCountMap] = await Promise.all([
    Community.find({
      _id: { $in: communityIds },
      status: 'active',
    })
      .sort({ name: 1 })
      .lean(),
    getActiveItemCountsByCommunityIds(communityIds),
  ]);

  return communities.map((comm) => {
    const m = membershipByCommId.get(comm._id.toString());
    return {
      ...buildCommunitySummary(comm, {
        userMembership: m || { status: 'active', role: null },
        userId,
        itemCountMap,
      }),
      description: comm.description,
    };
  });
}

/**
 * Searches communities by text with cursor-based pagination.
 */
export async function searchCommunities({ q, city, cursor, limit = 20, userId }) {
  const query = { status: 'active' };

  if (cursor) {
    query._id = { $gt: new mongoose.Types.ObjectId(cursor) };
  }

  if (city) {
    query.city = new RegExp(`^${escapeRegex(city)}$`, 'i');
  }

  if (q) {
    query.$text = { $search: q };
  }

  const communities = await Community.find(query)
    .sort({ _id: 1 })
    .limit(limit + 1)
    .lean();

  const hasNextPage = communities.length > limit;
  const results = hasNextPage ? communities.slice(0, limit) : communities;
  const nextCursor = hasNextPage ? results[results.length - 1]._id.toString() : null;

  const ids = results.map((c) => c._id);
  const [memberships, itemCountMap] = await Promise.all([
    userId && results.length > 0
      ? Membership.find({ userId, communityId: { $in: ids } }).lean()
      : Promise.resolve([]),
    getActiveItemCountsByCommunityIds(ids),
  ]);
  const userMembershipsMap = new Map(memberships.map((m) => [m.communityId.toString(), m]));

  const items = results.map((comm) => {
    const userMembership = userMembershipsMap.get(comm._id.toString());
    const isMember = userMembership && userMembership.status === 'active';

    const base = buildCommunitySummary(comm, {
      userMembership,
      userId,
      itemCountMap,
    });

    if (comm.type === 'private' && !isMember) {
      return base;
    }

    return {
      ...base,
      description: comm.description,
    };
  });

  return { items, nextCursor };
}

/**
 * Fetches community detail by ID.
 */
export async function getCommunityDetail(communityId, userId) {
  if (!mongoose.Types.ObjectId.isValid(communityId)) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 'Community not found', 404);
  }

  const community = await Community.findOne({
    _id: communityId,
    status: { $ne: 'deleted' },
  }).select('+inviteCode');

  if (!community) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 'Community not found', 404);
  }

  let membership = null;
  if (userId) {
    membership = await Membership.findOne({ communityId, userId }).lean();
  }

  const isMember = membership && membership.status === 'active';
  const isOwner = userId && community.ownerId.toString() === userId.toString();

  // Compute real database-driven statistics
  const activeCommunityItems = await Item.find(
    { communityIds: community._id, status: 'active' },
    '_id',
  ).lean();
  const communityItemIds = activeCommunityItems.map((i) => i._id);
  const successfulBorrowings =
    communityItemIds.length > 0
      ? await Booking.countDocuments({ itemId: { $in: communityItemIds }, status: 'completed' })
      : 0;

  const baseDetail = {
    id: community._id,
    name: community.name,
    slug: community.slug,
    category: community.category || 'Neighborhood',
    coverImageUrl: community.coverImageUrl || '',
    country: community.country || '',
    state: community.state || '',
    city: community.city,
    locality: community.locality || '',
    type: community.type,
    membershipApproval:
      community.membershipApproval || (community.type === 'private' ? 'admin_approval' : 'auto'),
    maxMembers: community.maxMembers ?? null,
    memberCount: community.memberCount,
    stats: {
      totalMembers: community.memberCount,
      totalItems: activeCommunityItems.length,
      successfulBorrowings,
    },
    status: community.status,
    createdAt: community.createdAt,
    updatedAt: community.updatedAt,
    membershipStatus: membership ? membership.status : 'none',
    userRole: membership?.role || null,
    isOwner: Boolean(isOwner),
    isAdmin: Boolean(isOwner || (isMember && membership?.role === 'moderator')),
  };

  if (isOwner) {
    baseDetail.inviteCode = community.inviteCode;
  }

  // Private community outsiders do not see description, rules, or map coordinates
  if (community.type === 'private' && !isMember && !isOwner) {
    return baseDetail;
  }

  return {
    ...baseDetail,
    description: community.description,
    rules: community.rules || '',
    pinCode: community.pinCode || '',
    formattedAddress: community.formattedAddress || '',
    placeId: community.placeId || '',
    location: {
      type: 'Point',
      coordinates: [
        Math.round(community.location.coordinates[0] * 100) / 100,
        Math.round(community.location.coordinates[1] * 100) / 100,
      ],
    },
  };
}

/**
 * Creates a new community. Enforces email verification, max created limit, and transaction.
 */
export async function createCommunity({
  userId,
  name,
  description = '',
  category = 'Neighborhood',
  coverImageUrl = '',
  country = '',
  state = '',
  city,
  locality = '',
  pinCode = '',
  formattedAddress = '',
  placeId = '',
  type,
  membershipApproval,
  rules = '',
  maxMembers = null,
  location,
}) {
  // Check limit on created communities
  const createdCount = await Community.countDocuments({
    ownerId: userId,
    status: { $ne: 'deleted' },
  });
  if (createdCount >= BUSINESS_CONFIG.MAX_COMMUNITIES_CREATED) {
    throw new AppError(
      ERROR_CODES.BAD_REQUEST,
      `You cannot create more than ${BUSINESS_CONFIG.MAX_COMMUNITIES_CREATED} communities`,
      400,
    );
  }

  // Generate unique slug
  const baseSlug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  let slug = baseSlug;
  const existingSlug = await Community.findOne({ slug });
  if (existingSlug) {
    slug = `${baseSlug}-${Date.now().toString().slice(-4)}`;
  }

  // Round coordinates to 2 decimals for location privacy
  const [lng, lat] = location.coordinates;
  const roundedCoordinates = [Math.round(lng * 100) / 100, Math.round(lat * 100) / 100];

  const inviteCode = type === 'private' ? generateInviteCode() : undefined;
  const effectiveApproval = membershipApproval || (type === 'private' ? 'admin_approval' : 'auto');

  // Run inside MongoDB transaction with retry
  return await runInTransaction(async (session) => {
    try {
      const community = await Community.create(
        [
          {
            name,
            slug,
            description,
            category,
            coverImageUrl,
            country,
            state,
            city,
            locality,
            pinCode,
            formattedAddress,
            placeId,
            type,
            membershipApproval: effectiveApproval,
            rules,
            maxMembers: maxMembers ?? null,
            ownerId: userId,
            location: { type: 'Point', coordinates: roundedCoordinates },
            memberCount: 1,
            inviteCode,
            status: 'active',
          },
        ],
        { session },
      );

      await Membership.create(
        [
          {
            communityId: community[0]._id,
            userId,
            role: 'owner',
            status: 'active',
            joinedAt: new Date(),
          },
        ],
        { session },
      );

      return community[0];
    } catch (err) {
      if (err.code === 11000) {
        throw new AppError(ERROR_CODES.CONFLICT, 'A community with this name already exists', 409);
      }
      throw err;
    }
  });
}

/**
 * Joins a community. Runs in a MongoDB transaction with automatic TransientTransactionError retries.
 * Instant for public; requires invite code or pending approval for private.
 */
export async function joinCommunity({ communityId, userId, inviteCode }) {
  return runInTransaction(async (session) => {
    const community = await Community.findById(communityId).select('+inviteCode').session(session);

    if (!community || community.status !== 'active') {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Community not found or inactive', 404);
    }

    const existingMembership = await Membership.findOne({ communityId, userId }).session(session);

    if (existingMembership) {
      if (existingMembership.status === 'active') {
        throw new AppError(ERROR_CODES.CONFLICT, 'You are already a member of this community', 409);
      }
      if (existingMembership.status === 'pending') {
        throw new AppError(
          ERROR_CODES.CONFLICT,
          'Your join request is already pending approval',
          409,
        );
      }

      // Check 24-hour cooldown after rejection
      if (existingMembership.rejectedAt) {
        const cooldownMs = BUSINESS_CONFIG.COMMUNITY_REQUEST_COOLDOWN_SECONDS * 1000;
        const elapsed = Date.now() - new Date(existingMembership.rejectedAt).getTime();
        if (elapsed < cooldownMs) {
          const remainingHours = Math.ceil((cooldownMs - elapsed) / (1000 * 60 * 60));
          throw new AppError(
            ERROR_CODES.FORBIDDEN,
            `Please wait ${remainingHours} hour(s) before requesting to join again`,
            403,
          );
        }
      } else if (existingMembership.status === 'removed') {
        throw new AppError(
          ERROR_CODES.FORBIDDEN,
          'You were removed by the community owner and cannot re-join',
          403,
        );
      }
    }

    // Check max communities joined
    const activeJoined = await Membership.countDocuments({ userId, status: 'active' }).session(
      session,
    );
    if (activeJoined >= BUSINESS_CONFIG.MAX_COMMUNITIES_JOINED) {
      throw new AppError(
        ERROR_CODES.BAD_REQUEST,
        `You cannot join more than ${BUSINESS_CONFIG.MAX_COMMUNITIES_JOINED} communities`,
        400,
      );
    }

    let status = 'active';
    let isIncrement = true;

    const requiresApproval =
      community.type === 'private' || community.membershipApproval === 'admin_approval';

    if (requiresApproval) {
      if (
        community.type === 'private' &&
        inviteCode &&
        inviteCode.trim().toUpperCase() === community.inviteCode
      ) {
        status = 'active';
      } else if (community.type === 'private' && inviteCode) {
        throw new AppError(ERROR_CODES.FORBIDDEN, 'Invalid invite code for private community', 403);
      } else {
        // Submit request for owner approval
        status = 'pending';
        isIncrement = false;
        notifyCommunityOwner(community.ownerId, community._id, userId);
      }
    }

    if (isIncrement && community.maxMembers && community.memberCount >= community.maxMembers) {
      throw new AppError(
        ERROR_CODES.CONFLICT,
        'This community has reached its maximum member limit',
        409,
      );
    }

    if (existingMembership) {
      existingMembership.status = status;
      existingMembership.rejectedAt = null;
      if (status === 'active') existingMembership.joinedAt = new Date();
      await existingMembership.save({ session });
    } else {
      await Membership.create(
        [
          {
            communityId,
            userId,
            role: 'member',
            status,
            joinedAt: status === 'active' ? new Date() : null,
          },
        ],
        { session },
      );
    }

    if (isIncrement) {
      await Community.updateOne({ _id: communityId }, { $inc: { memberCount: 1 } }, { session });
    }

    return {
      status,
      message:
        status === 'active'
          ? 'Joined community successfully'
          : 'Request submitted to community owner for approval',
    };
  });
}

/**
 * Leaves a community. Runs in a MongoDB transaction.
 */
export async function leaveCommunity(communityId, userId) {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const community = await Community.findById(communityId).session(session);
    if (!community) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Community not found', 404);
    }

    if (community.ownerId.toString() === userId.toString()) {
      throw new AppError(
        ERROR_CODES.BAD_REQUEST,
        'As the owner, you cannot leave the community. Transfer ownership or delete it.',
        400,
      );
    }

    const membership = await Membership.findOneAndDelete({ communityId, userId }).session(session);
    if (!membership || membership.status !== 'active') {
      throw new AppError(
        ERROR_CODES.BAD_REQUEST,
        'You are not an active member of this community',
        400,
      );
    }

    community.memberCount = Math.max(0, community.memberCount - 1);
    await community.save({ session });

    // Remove community from user's items and pause orphaned items (Phase 3 refinement 12)
    await handleCommunityMembershipLoss(userId, communityId, session);

    await session.commitTransaction();
    return true;
  } catch (err) {
    await session.abortTransaction();
    throw err;
  } finally {
    await session.endSession();
  }
}

/**
 * Cancels a user's own pending request.
 */
export async function cancelJoinRequest(communityId, userId) {
  const deleted = await Membership.findOneAndDelete({
    communityId,
    userId,
    status: 'pending',
  });

  if (!deleted) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 'No pending request found to cancel', 404);
  }

  return true;
}

async function assertCommunityAdminOrOwner(community, userId, session = null) {
  if (!community || community.status === 'deleted') {
    throw new AppError(ERROR_CODES.NOT_FOUND, 'Community not found', 404);
  }
  const isOwner = community.ownerId.toString() === userId.toString();
  if (isOwner) return { isOwner: true, isAdmin: true };

  const adminMembership = await Membership.findOne({
    communityId: community._id,
    userId,
    status: 'active',
    role: 'moderator',
  }).session(session);

  if (!adminMembership) {
    throw new AppError(
      ERROR_CODES.FORBIDDEN,
      'Only community administrators can perform this action',
      403,
    );
  }
  return { isOwner: false, isAdmin: true };
}

/**
 * Lists pending join requests (owner or admin only).
 */
export async function getPendingRequests(communityId, actorUserId) {
  const community = await Community.findById(communityId);
  await assertCommunityAdminOrOwner(community, actorUserId);

  const requests = await Membership.find({ communityId, status: 'pending' })
    .populate('userId', 'name photoUrl trustScore createdAt')
    .lean();

  return requests.map((r) => ({
    membershipId: r._id,
    user: r.userId,
    requestedAt: r.createdAt,
  }));
}

/**
 * Approves a pending join request (owner or admin). Enforces maxMembers inside transaction.
 */
export async function approveRequest(communityId, actorUserId, targetUserId) {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const community = await Community.findById(communityId).session(session);
    await assertCommunityAdminOrOwner(community, actorUserId, session);

    if (
      community.maxMembers !== null &&
      community.maxMembers !== undefined &&
      community.memberCount >= community.maxMembers
    ) {
      throw new AppError(
        ERROR_CODES.CONFLICT,
        'Community has reached its maximum member limit',
        409,
      );
    }

    const membership = await Membership.findOne({
      communityId,
      userId: targetUserId,
      status: 'pending',
    }).session(session);

    if (!membership) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Pending request not found', 404);
    }

    membership.status = 'active';
    membership.joinedAt = new Date();
    await membership.save({ session });

    community.memberCount += 1;
    await community.save({ session });

    await session.commitTransaction();
    return true;
  } catch (err) {
    await session.abortTransaction();
    throw err;
  } finally {
    await session.endSession();
  }
}

/**
 * Rejects a pending join request (owner or admin). Sets rejectedAt for 24h cooldown.
 */
export async function rejectRequest(communityId, actorUserId, targetUserId) {
  const community = await Community.findById(communityId);
  await assertCommunityAdminOrOwner(community, actorUserId);

  const membership = await Membership.findOne({
    communityId,
    userId: targetUserId,
    status: 'pending',
  });

  if (!membership) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 'Pending request not found', 404);
  }

  membership.status = 'removed';
  membership.rejectedAt = new Date();
  await membership.save();

  return true;
}

/**
 * Removes a member (owner or admin). Creator cannot be removed; moderators cannot remove other moderators.
 * Never alters existing booking records.
 */
export async function removeMember(communityId, actorUserId, targetUserId) {
  if (actorUserId.toString() === targetUserId.toString()) {
    throw new AppError(
      ERROR_CODES.BAD_REQUEST,
      'Owner cannot be removed. Transfer ownership instead.',
      400,
    );
  }

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const community = await Community.findById(communityId).session(session);
    const { isOwner } = await assertCommunityAdminOrOwner(community, actorUserId, session);

    if (community.ownerId.toString() === targetUserId.toString()) {
      throw new AppError(
        ERROR_CODES.FORBIDDEN,
        'The original community creator cannot be removed',
        403,
      );
    }

    const membership = await Membership.findOne({
      communityId,
      userId: targetUserId,
      status: 'active',
    }).session(session);

    if (!membership) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Active membership not found', 404);
    }

    if (membership.role === 'moderator' && !isOwner) {
      throw new AppError(
        ERROR_CODES.FORBIDDEN,
        'Only the community creator can remove an administrator',
        403,
      );
    }

    membership.status = 'removed';
    await membership.save({ session });

    community.memberCount = Math.max(0, community.memberCount - 1);
    await community.save({ session });

    // Remove community from user's items and pause orphaned items (Phase 3 refinement 12)
    await handleCommunityMembershipLoss(targetUserId, communityId, session);

    await session.commitTransaction();
    return true;
  } catch (err) {
    await session.abortTransaction();
    throw err;
  } finally {
    await session.endSession();
  }
}

/**
 * Promotes or demotes an active community member between 'member' and 'moderator' (creator only).
 */
export async function updateMemberRole(communityId, ownerId, targetUserId, newRole) {
  const community = await Community.findOne({ _id: communityId, status: { $ne: 'deleted' } });
  if (!community) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 'Community not found', 404);
  }
  if (community.ownerId.toString() !== ownerId.toString()) {
    throw new AppError(
      ERROR_CODES.FORBIDDEN,
      'Only the community creator can manage administrator roles',
      403,
    );
  }
  if (community.ownerId.toString() === targetUserId.toString()) {
    throw new AppError(
      ERROR_CODES.BAD_REQUEST,
      'Creator ownership role cannot be changed here',
      400,
    );
  }

  const membership = await Membership.findOne({
    communityId,
    userId: targetUserId,
    status: 'active',
  });
  if (!membership) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 'Active membership not found', 404);
  }

  membership.role = newRole;
  await membership.save();

  return {
    userId: membership.userId,
    role: membership.role,
  };
}

/**
 * Transfers community ownership to an active member.
 */
export async function transferOwnership(communityId, currentOwnerId, newOwnerId) {
  if (currentOwnerId.toString() === newOwnerId.toString()) {
    throw new AppError(ERROR_CODES.BAD_REQUEST, 'Target user is already the owner', 400);
  }

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const community = await Community.findById(communityId).session(session);
    if (!community || community.ownerId.toString() !== currentOwnerId.toString()) {
      throw new AppError(
        ERROR_CODES.FORBIDDEN,
        'Only the current owner can transfer ownership',
        403,
      );
    }

    const newOwnerMembership = await Membership.findOne({
      communityId,
      userId: newOwnerId,
      status: 'active',
    }).session(session);

    if (!newOwnerMembership) {
      throw new AppError(
        ERROR_CODES.BAD_REQUEST,
        'New owner must be an active member of this community',
        400,
      );
    }

    // Update community owner
    community.ownerId = newOwnerId;
    await community.save({ session });

    // Update memberships
    await Membership.updateOne(
      { communityId, userId: currentOwnerId },
      { role: 'member' },
      { session },
    );

    newOwnerMembership.role = 'owner';
    await newOwnerMembership.save({ session });

    await session.commitTransaction();
    return true;
  } catch (err) {
    await session.abortTransaction();
    throw err;
  } finally {
    await session.endSession();
  }
}

/**
 * Soft-deletes a community (original creator / owner only) inside a MongoDB transaction.
 * Blocks deletion if any item in the community has unresolved/active borrowing bookings.
 * Preserves historical bookings, ledger records, and items shared with other communities.
 */
export async function deleteCommunity(communityId, ownerId, { confirmName } = {}) {
  if (!mongoose.Types.ObjectId.isValid(communityId)) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 'Community not found', 404);
  }

  return runInTransaction(async (session) => {
    const community = await Community.findOne({
      _id: communityId,
      status: { $ne: 'deleted' },
    })
      .select('+inviteCode')
      .session(session);

    if (!community) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Community not found', 404);
    }

    if (community.ownerId.toString() !== ownerId.toString()) {
      throw new AppError(
        ERROR_CODES.FORBIDDEN,
        'Only the community creator can delete this community',
        403,
      );
    }

    if (confirmName !== undefined && confirmName.trim() !== community.name.trim()) {
      throw new AppError(
        ERROR_CODES.BAD_REQUEST,
        'Confirmation name does not match the community name',
        400,
      );
    }

    // Check for active or pending borrowing obligations on items associated with this community
    const communityItems = await Item.find({ communityIds: community._id })
      .select('_id')
      .session(session)
      .lean();

    if (communityItems.length > 0) {
      const itemIds = communityItems.map((item) => item._id);
      const unresolvedStatuses = ['requested', ...BUSINESS_CONFIG.ACTIVE_BOOKING_STATUSES];
      const hasActiveBookings = await Booking.exists({
        itemId: { $in: itemIds },
        status: { $in: unresolvedStatuses },
      }).session(session);

      if (hasActiveBookings) {
        throw new AppError(
          ERROR_CODES.CONFLICT,
          'Cannot delete community while active or pending borrowing bookings exist for its items. Resolve all ongoing borrowings first.',
          409,
        );
      }
    }

    // Soft-delete community and invalidate invitations
    community.status = 'deleted';
    community.inviteCode = undefined;
    community.memberCount = 0;
    await community.save({ session });

    // Close active memberships and pending join requests while preserving historical records
    await Membership.updateMany(
      { communityId: community._id, status: { $in: ['active', 'pending'] } },
      { $set: { status: 'removed', removedAt: new Date() } },
      { session },
    );

    // Detach community from items without deleting items shared with other communities
    await Item.updateMany(
      { communityIds: community._id },
      { $pull: { communityIds: community._id } },
      { session },
    );

    return true;
  });
}

/**
 * Regenerates the private community invite code (owner only).
 */
export async function regenerateInviteCode(communityId, ownerId) {
  const community = await Community.findById(communityId);
  if (!community || community.ownerId.toString() !== ownerId.toString()) {
    throw new AppError(
      ERROR_CODES.FORBIDDEN,
      'Only the community owner can regenerate invite codes',
      403,
    );
  }

  community.inviteCode = generateInviteCode();
  await community.save();
  return { inviteCode: community.inviteCode };
}

/**
 * Lists active community members (Members-only! Filters out blocked users).
 */
export async function getCommunityMembers(communityId, userId) {
  const membership = await Membership.findOne({ communityId, userId, status: 'active' });
  if (!membership) {
    throw new AppError(
      ERROR_CODES.FORBIDDEN,
      'Member list is private and accessible to active members only',
      403,
    );
  }

  // Find blocked users to filter them out (Rule 14)
  const blocks = await Block.find({
    $or: [{ blockerId: userId }, { blockedId: userId }],
  }).lean();

  const blockedUserIds = new Set(
    blocks.map((b) =>
      b.blockerId.toString() === userId.toString()
        ? b.blockedId.toString()
        : b.blockerId.toString(),
    ),
  );

  const members = await Membership.find({ communityId, status: 'active' })
    .populate('userId', 'name photoUrl trustScore')
    .lean();

  return members
    .filter((m) => m.userId && !blockedUserIds.has(m.userId._id.toString()))
    .map((m) => ({
      userId: m.userId._id,
      name: m.userId.name,
      photoUrl: m.userId.photoUrl,
      trustScore: m.userId.trustScore,
      role: m.role,
      joinedAt: m.joinedAt,
    }));
}

/**
 * Recounts and syncs active member count (used by nightly background job).
 */
export async function recountCommunityMemberships(communityId) {
  const actualCount = await Membership.countDocuments({ communityId, status: 'active' });
  await Community.updateOne({ _id: communityId }, { memberCount: actualCount });
  return actualCount;
}

/**
 * Lists active items belonging to a community.
 * Enforces private community access restrictions.
 */
export async function getCommunityItems(communityId, userId) {
  if (!mongoose.Types.ObjectId.isValid(communityId)) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 'Community not found', 404);
  }

  const community = await Community.findOne({
    _id: communityId,
    status: { $ne: 'deleted' },
  }).lean();

  if (!community) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 'Community not found', 404);
  }

  if (community.type === 'private') {
    const isOwner = userId && community.ownerId.toString() === userId.toString();
    const membership = userId
      ? await Membership.findOne({ communityId, userId, status: 'active' }).lean()
      : null;
    if (!isOwner && !membership) {
      throw new AppError(
        ERROR_CODES.FORBIDDEN,
        'Only active members can view items in a private community',
        403,
      );
    }
  }

  let excludedOwnerIds = [];
  if (userId) {
    const blocks = await Block.find({
      $or: [{ blockerId: userId }, { blockedId: userId }],
    }).lean();
    excludedOwnerIds = blocks.map((b) => (b.blockerId.equals(userId) ? b.blockedId : b.blockerId));
  }

  const items = await Item.find({
    communityIds: communityId,
    status: 'active',
    ...(excludedOwnerIds.length > 0 ? { ownerId: { $nin: excludedOwnerIds } } : {}),
  })
    .sort({ createdAt: -1, _id: -1 })
    .limit(50)
    .populate('ownerId', 'name photoUrl trustScore ratingAvg ratingCount');

  return items.map((item) => formatItemResponse(item));
}

/**
 * Updates community settings (Owner / Administrator only).
 */
export async function updateCommunity(communityId, ownerId, updateData) {
  if (!mongoose.Types.ObjectId.isValid(communityId)) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 'Community not found', 404);
  }

  const community = await Community.findOne({
    _id: communityId,
    status: { $ne: 'deleted' },
  });

  if (!community) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 'Community not found', 404);
  }

  await assertCommunityAdminOrOwner(community, ownerId);

  const allowedFields = [
    'name',
    'description',
    'category',
    'coverImageUrl',
    'country',
    'state',
    'city',
    'locality',
    'pinCode',
    'formattedAddress',
    'placeId',
    'type',
    'membershipApproval',
    'rules',
    'maxMembers',
  ];

  for (const field of allowedFields) {
    if (updateData[field] !== undefined) {
      community[field] = updateData[field];
    }
  }

  if (updateData.location?.coordinates) {
    const [lng, lat] = updateData.location.coordinates;
    community.location = {
      type: 'Point',
      coordinates: [Math.round(lng * 100) / 100, Math.round(lat * 100) / 100],
    };
  }

  if (updateData.type === 'private' && !community.inviteCode) {
    community.inviteCode = generateInviteCode();
  }

  try {
    await community.save();
    return getCommunityDetail(community._id.toString(), ownerId);
  } catch (err) {
    if (err.code === 11000) {
      throw new AppError(ERROR_CODES.CONFLICT, 'A community with this name already exists', 409);
    }
    throw err;
  }
}
