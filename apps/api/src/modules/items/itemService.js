/**
 * @file apps/api/src/modules/items/itemService.js
 * Business logic and database interactions for Items, Search, and Availability.
 */

import mongoose from 'mongoose';
import { AppError, ERROR_CODES, BUSINESS_CONFIG } from '@borrowloop/shared';
import Item from '../../models/Item.js';
import ItemDayLock from '../../models/ItemDayLock.js';
import Community from '../../models/Community.js';
import Membership from '../../models/Membership.js';
import Block from '../../models/Block.js';
import User from '../../models/User.js';
import { isValidCloudinaryPhotoUrl, buildCdnImageUrl } from '../../services/uploadService.js';
import { hasActiveBookings } from '../../services/bookingGuard.js';
import { runInTransaction, formatDistanceBand } from '../communities/communityService.js';
import {
  getTodayIST,
  getCurrentMonthIST,
  getDaysInRange,
  getMonthBounds,
  monthsDiff,
} from '../../common/dates.js';

/**
 * Calculates Haversine distance in meters between two coordinates.
 */
export function haversineDistanceMeters(lat1, lon1, lat2, lon2) {
  const R = 6371e3; // Earth radius in meters
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
  const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}

/**
 * Scans title and description for prohibited words.
 *
 * @param {string} title
 * @param {string} description
 * @returns {boolean} true if prohibited words found
 */
export function containsProhibitedWords(title, description) {
  const combined = `${title || ''} ${description || ''}`.toLowerCase();
  return BUSINESS_CONFIG.PROHIBITED_WORDS_BLOCKLIST.some((word) => {
    const regex = new RegExp(`\\b${word}\\b`, 'i');
    return regex.test(combined);
  });
}

/**
 * Formats an item document for public/member consumption:
 * Strips exact coordinates and attaches computed distance band and CDN variants.
 */
export function formatItemResponse(itemDoc, requesterCoords = null) {
  const obj = itemDoc.toObject ? itemDoc.toObject() : { ...itemDoc };

  let distanceBand = null;
  if (
    requesterCoords &&
    typeof requesterCoords.lat === 'number' &&
    typeof requesterCoords.lng === 'number' &&
    obj.location &&
    Array.isArray(obj.location.coordinates)
  ) {
    const [itemLng, itemLat] = obj.location.coordinates;
    const distanceMeters = haversineDistanceMeters(
      requesterCoords.lat,
      requesterCoords.lng,
      itemLat,
      itemLng,
    );
    distanceBand = formatDistanceBand(distanceMeters);
  }

  // Strict Privacy: Never expose coordinates
  delete obj.location;
  delete obj.__v;

  obj.distanceBand = distanceBand;

  // Attach CDN variant photos
  if (Array.isArray(obj.photos)) {
    obj.photoVariants = obj.photos.map((photo) => ({
      original: photo,
      thumbnail: buildCdnImageUrl(photo, { width: 300, height: 300, crop: 'fill' }),
      card: buildCdnImageUrl(photo, { width: 600, crop: 'limit' }),
    }));
  }

  return obj;
}

/**
 * Creates a new item listing.
 */
export async function createItem(user, itemData) {
  // 1. User verification & status checks (Rule 13)
  if (!user.emailVerified) {
    throw new AppError(
      ERROR_CODES.EMAIL_NOT_VERIFIED,
      'You must verify your email before listing an item',
      403,
    );
  }
  if (user.status !== 'active') {
    throw new AppError(ERROR_CODES.FORBIDDEN, 'Your account is not active', 403);
  }

  // 2. Active items limit check (Rule 13)
  const activeCount = await Item.countDocuments({
    ownerId: user._id,
    status: { $in: ['active', 'paused', 'pending_review'] },
  });
  if (activeCount >= BUSINESS_CONFIG.MAX_ACTIVE_ITEMS_PER_USER) {
    throw new AppError(
      ERROR_CODES.VALIDATION_ERROR,
      `You have reached the maximum limit of ${BUSINESS_CONFIG.MAX_ACTIVE_ITEMS_PER_USER} active items`,
      400,
    );
  }

  // 3. Photo validation (Rule 7: folder borrowloop/items/<userId>/)
  for (const photoUrl of itemData.photos) {
    const isValid = isValidCloudinaryPhotoUrl(photoUrl, 'item', user._id.toString());
    if (!isValid) {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        `Photo does not belong to authorized user storage: ${photoUrl}`,
        400,
      );
    }
  }

  // 4. Communities validation (Rule 1)
  const activeMemberships = await Membership.find({
    userId: user._id,
    communityId: { $in: itemData.communityIds },
    status: 'active',
  });
  if (activeMemberships.length !== itemData.communityIds.length) {
    throw new AppError(
      ERROR_CODES.VALIDATION_ERROR,
      'You must be an active member of all specified communities to list an item in them',
      400,
    );
  }

  const communities = await Community.find({
    _id: { $in: itemData.communityIds },
    status: 'active',
  });
  if (communities.length !== itemData.communityIds.length) {
    throw new AppError(
      ERROR_CODES.VALIDATION_ERROR,
      'One or more specified communities are suspended or unavailable',
      400,
    );
  }

  // 5. Prohibited words check -> sets status to pending_review (Rule 6)
  const isSuspicious = containsProhibitedWords(itemData.title, itemData.description);
  const initialStatus = isSuspicious ? 'pending_review' : 'active';

  // 6. Data-sensitive categories check (Rule 6)
  let electronicsWarningAcceptedAt = null;
  if (BUSINESS_CONFIG.DATA_SENSITIVE_CATEGORIES.includes(itemData.category)) {
    if (!itemData.electronicsWarningAccepted) {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        'You must acknowledge the data-reset warning for electronics and storage devices',
        400,
      );
    }
    electronicsWarningAcceptedAt = new Date();
  }

  // 7. Location rounding and fallback to community area (Rule 8)
  let coordinates;
  if (
    itemData.location &&
    typeof itemData.location.lat === 'number' &&
    typeof itemData.location.lng === 'number'
  ) {
    coordinates = [
      Number(itemData.location.lng.toFixed(2)),
      Number(itemData.location.lat.toFixed(2)),
    ];
  } else {
    // Fall back to primary community's location
    coordinates = communities[0].location.coordinates;
  }

  let initialBlockedDates = [];
  if (Array.isArray(itemData.blockedDates) && itemData.blockedDates.length > 0) {
    initialBlockedDates = resolveAndValidateOwnerDates({ dates: itemData.blockedDates });
  }

  return runInTransaction(async (session) => {
    const [item] = await Item.create(
      [
        {
          ownerId: user._id,
          title: itemData.title,
          description: itemData.description,
          category: itemData.category,
          condition: itemData.condition,
          pickupOptions: itemData.pickupOptions || ['self_pickup'],
          photos: itemData.photos,
          rentPerDayPaise: itemData.rentPerDayPaise,
          depositPaise: itemData.depositPaise,
          lateFeePerDayPaise: itemData.lateFeePerDayPaise || 0,
          minDays: itemData.minDays || BUSINESS_CONFIG.MIN_BOOKING_DAYS,
          maxDays: itemData.maxDays || BUSINESS_CONFIG.MAX_BOOKING_DAYS,
          communityIds: itemData.communityIds,
          location: {
            type: 'Point',
            coordinates,
          },
          status: initialStatus,
          electronicsWarningAcceptedAt,
        },
      ],
      { session },
    );

    if (initialBlockedDates.length > 0) {
      await ItemDayLock.insertMany(
        initialBlockedDates.map((day) => ({
          itemId: item._id,
          day,
          bookingId: null,
        })),
        { session },
      );
    }

    return formatItemResponse(item);
  });
}

/**
 * Updates an item listing with whitelist verification and booking conflict guards.
 */
export async function updateItem(user, itemId, updateData) {
  const item = await Item.findById(itemId);
  if (!item || item.status === 'removed') {
    throw new AppError(ERROR_CODES.NOT_FOUND, 'Item not found', 404);
  }

  // Owner check (Rule 10 IDOR prevention)
  if (item.ownerId.toString() !== user._id.toString()) {
    throw new AppError(
      ERROR_CODES.FORBIDDEN,
      'You do not have permission to modify this item',
      403,
    );
  }

  // Check active booking status (Rule 5)
  const isBookingActive = await hasActiveBookings(item._id);

  const restrictedFields = [
    'rentPerDayPaise',
    'depositPaise',
    'lateFeePerDayPaise',
    'minDays',
    'maxDays',
    'communityIds',
    'category',
    'condition',
    'location',
  ];

  if (isBookingActive) {
    for (const field of restrictedFields) {
      if (updateData[field] !== undefined) {
        throw new AppError(
          ERROR_CODES.CONFLICT,
          `Cannot modify ${field} while an active booking is in progress`,
          409,
        );
      }
    }
  }

  // Photo validation if updating photos
  if (updateData.photos) {
    for (const photoUrl of updateData.photos) {
      const isValid = isValidCloudinaryPhotoUrl(photoUrl, 'item', user._id.toString());
      if (!isValid) {
        throw new AppError(
          ERROR_CODES.VALIDATION_ERROR,
          `Photo does not belong to authorized user storage: ${photoUrl}`,
          400,
        );
      }
    }
    item.photos = updateData.photos;
  }

  // Community validation if updating communities
  if (updateData.communityIds) {
    const activeMemberships = await Membership.find({
      userId: user._id,
      communityId: { $in: updateData.communityIds },
      status: 'active',
    });
    if (activeMemberships.length !== updateData.communityIds.length) {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        'You must be an active member of all specified communities',
        400,
      );
    }
    item.communityIds = updateData.communityIds;
  }

  if (updateData.title !== undefined) item.title = updateData.title;
  if (updateData.description !== undefined) item.description = updateData.description;
  if (updateData.category !== undefined) item.category = updateData.category;
  if (updateData.condition !== undefined) item.condition = updateData.condition;
  if (updateData.rentPerDayPaise !== undefined) item.rentPerDayPaise = updateData.rentPerDayPaise;
  if (updateData.depositPaise !== undefined) item.depositPaise = updateData.depositPaise;
  if (updateData.lateFeePerDayPaise !== undefined)
    item.lateFeePerDayPaise = updateData.lateFeePerDayPaise;
  if (updateData.minDays !== undefined) item.minDays = updateData.minDays;
  if (updateData.maxDays !== undefined) item.maxDays = updateData.maxDays;

  // Status toggle (only active or paused)
  if (updateData.status && ['active', 'paused'].includes(updateData.status)) {
    item.status = updateData.status;
  }

  // Prohibited words check
  if (updateData.title || updateData.description) {
    if (containsProhibitedWords(item.title, item.description)) {
      item.status = 'pending_review';
    }
  }

  if (updateData.location) {
    item.location = {
      type: 'Point',
      coordinates: [
        Number(updateData.location.lng.toFixed(2)),
        Number(updateData.location.lat.toFixed(2)),
      ],
    };
  }

  await item.save();
  return formatItemResponse(item);
}

/**
 * Deletes (soft-deletes) an item listing.
 */
export async function deleteItem(user, itemId) {
  const item = await Item.findById(itemId);
  if (!item || item.status === 'removed') {
    throw new AppError(ERROR_CODES.NOT_FOUND, 'Item not found', 404);
  }

  // Owner check (Rule 10)
  if (item.ownerId.toString() !== user._id.toString()) {
    throw new AppError(
      ERROR_CODES.FORBIDDEN,
      'You do not have permission to delete this item',
      403,
    );
  }

  // Active booking check (Rule 5)
  const isBookingActive = await hasActiveBookings(item._id);
  if (isBookingActive) {
    throw new AppError(
      ERROR_CODES.CONFLICT,
      'Cannot delete an item while an active booking is in progress',
      409,
    );
  }

  item.status = 'removed';
  await item.save();
  return { success: true };
}

/**
 * Gets details of a single item, enforcing visibility rules.
 */
export async function getItemById(requesterUser, itemId, requesterCoords = null) {
  const item = await Item.findById(itemId)
    .populate('ownerId', 'name photoUrl trustScore ratingAvg ratingCount status')
    .populate('communityIds', 'name city status');

  if (!item || item.status === 'removed') {
    throw new AppError(ERROR_CODES.NOT_FOUND, 'Item not found', 404);
  }

  const isOwner = requesterUser && item.ownerId._id.toString() === requesterUser._id.toString();

  // If item is pending_review, hidden, or paused, only the owner can see it
  if (!isOwner && item.status !== 'active') {
    throw new AppError(ERROR_CODES.NOT_FOUND, 'Item not found', 404);
  }

  // Check owner status (Rule 1)
  if (!isOwner && item.ownerId.status !== 'active') {
    throw new AppError(ERROR_CODES.NOT_FOUND, 'Item not found', 404);
  }

  // Check if owner or requester is blocked (Rule 1)
  if (!isOwner && requesterUser) {
    const isBlocked = await Block.exists({
      $or: [
        { blockerId: requesterUser._id, blockedId: item.ownerId._id },
        { blockerId: item.ownerId._id, blockedId: requesterUser._id },
      ],
    });
    if (isBlocked) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Item not found', 404);
    }
  }

  // Visibility Rule (Rule 1): Item is visible ONLY to active members of its active communities
  if (!isOwner) {
    if (!requesterUser) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Item not found', 404);
    }

    const activeCommunityIds = item.communityIds
      .filter((c) => c.status === 'active')
      .map((c) => c._id);

    if (activeCommunityIds.length === 0) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Item not found', 404);
    }

    const isMember = await Membership.exists({
      userId: requesterUser._id,
      communityId: { $in: activeCommunityIds },
      status: 'active',
    });

    if (!isMember) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Item not found', 404);
    }
  }

  return formatItemResponse(item, requesterCoords);
}

/**
 * Searches and browses items across communities where requester is an active member.
 */
export async function searchItems(requesterUser, queryParams) {
  // 1. Find requester's active community memberships
  const memberships = await Membership.find(
    { userId: requesterUser._id, status: 'active' },
    'communityId',
  );
  const joinedCommunityIds = memberships.map((m) => m.communityId);

  // Filter to active (non-suspended, non-deleted) communities
  const activeCommunities = await Community.find(
    { _id: { $in: joinedCommunityIds }, status: 'active' },
    '_id',
  );
  const eligibleCommunityIds = activeCommunities.map((c) => c._id);

  if (eligibleCommunityIds.length === 0) {
    return { items: [], nextCursor: null };
  }

  // 2. Exclude blocked users (Rule 1)
  const blocks = await Block.find({
    $or: [{ blockerId: requesterUser._id }, { blockedId: requesterUser._id }],
  });
  const blockedUserIds = blocks.map((b) =>
    b.blockerId.equals(requesterUser._id) ? b.blockedId : b.blockerId,
  );

  // 3. Exclude banned or inactive owners
  const inactiveUsers = await User.find({ status: { $ne: 'active' } }, '_id');
  const excludedOwnerIds = [...blockedUserIds, ...inactiveUsers.map((u) => u._id)];

  // 4. Build base MongoDB filter
  const filter = {
    status: 'active',
    ownerId: { $nin: excludedOwnerIds },
  };

  // Specific community filter or all joined eligible communities
  if (queryParams.communityId) {
    const isEligible = eligibleCommunityIds.some((id) => id.toString() === queryParams.communityId);
    if (!isEligible) {
      return { items: [], nextCursor: null };
    }
    filter.communityIds = queryParams.communityId;
  } else {
    filter.communityIds = { $in: eligibleCommunityIds };
  }

  if (queryParams.category) {
    filter.category = queryParams.category;
  }

  if (queryParams.condition) {
    filter.condition = queryParams.condition;
  }

  if (queryParams.pickupOption) {
    if (queryParams.pickupOption === 'self_pickup') {
      filter.$and = filter.$and || [];
      filter.$and.push({
        $or: [{ pickupOptions: 'self_pickup' }, { pickupOptions: { $exists: false } }],
      });
    } else {
      filter.pickupOptions = queryParams.pickupOption;
    }
  }

  if (queryParams.listedWithin) {
    let sinceDate = null;
    if (queryParams.listedWithin === 'today') {
      sinceDate = new Date(`${getTodayIST()}T00:00:00.000+05:30`);
    } else if (queryParams.listedWithin === '7d') {
      sinceDate = new Date(Date.now() - 7 * 86400_000);
    } else if (queryParams.listedWithin === '30d') {
      sinceDate = new Date(Date.now() - 30 * 86400_000);
    }
    if (sinceDate) {
      filter.createdAt = { $gte: sinceDate };
    }
  }

  if (queryParams.minOwnerRating !== undefined || queryParams.ownerType) {
    const ownerFilter = { status: 'active' };
    if (queryParams.minOwnerRating !== undefined) {
      ownerFilter.ratingAvg = { $gte: queryParams.minOwnerRating };
    }
    if (queryParams.ownerType) {
      if (queryParams.ownerType === 'individual') {
        ownerFilter.$or = [{ accountType: 'individual' }, { accountType: { $exists: false } }];
      } else {
        ownerFilter.accountType = queryParams.ownerType;
      }
    }
    const matchingOwners = await User.find(ownerFilter, '_id');
    const matchingOwnerIds = matchingOwners
      .map((u) => u._id)
      .filter((id) => !excludedOwnerIds.some((ex) => ex.equals(id)));
    if (matchingOwnerIds.length === 0) {
      return { items: [], nextCursor: null };
    }
    delete filter.ownerId;
    filter.ownerId = { $in: matchingOwnerIds };
  }

  if (queryParams.minPrice !== undefined || queryParams.maxPrice !== undefined) {
    filter.rentPerDayPaise = {};
    if (queryParams.minPrice !== undefined) filter.rentPerDayPaise.$gte = queryParams.minPrice;
    if (queryParams.maxPrice !== undefined) filter.rentPerDayPaise.$lte = queryParams.maxPrice;
  }

  if (queryParams.priceType === 'free') {
    filter.rentPerDayPaise = { ...(filter.rentPerDayPaise || {}), $eq: 0 };
  } else if (queryParams.priceType === 'paid') {
    filter.rentPerDayPaise = { ...(filter.rentPerDayPaise || {}), $gt: 0 };
  }

  if (queryParams.depositType === 'none') {
    filter.depositPaise = 0;
  } else if (queryParams.depositType === 'required') {
    filter.depositPaise = { $gt: 0 };
  }

  // 5. Geospatial + Text Search (Rule 2: $text + $geoWithin centerSphere)
  const hasTextQuery = Boolean(queryParams.q && queryParams.q.trim());
  if (hasTextQuery) {
    filter.$text = { $search: queryParams.q.trim() };
  }

  const hasGeoQuery = typeof queryParams.lat === 'number' && typeof queryParams.lng === 'number';
  if (hasGeoQuery) {
    const radiusKm = queryParams.radius || BUSINESS_CONFIG.DEFAULT_SEARCH_RADIUS_KM;
    const radiusInRadians = radiusKm / 6378.1;
    filter.location = {
      $geoWithin: {
        $centerSphere: [[queryParams.lng, queryParams.lat], radiusInRadians],
      },
    };
  }

  // 6. Date filtering constraints on minDays / maxDays (Rule 3)
  let requestedDays = [];
  if (queryParams.from && queryParams.to) {
    const todayIST = getTodayIST();
    if (queryParams.from < todayIST) {
      throw new AppError(ERROR_CODES.VALIDATION_ERROR, 'Cannot search for dates in the past', 400);
    }
    requestedDays = getDaysInRange(queryParams.from, queryParams.to);
    const daysCount = requestedDays.length;

    filter.minDays = { $lte: daysCount };
    filter.maxDays = { $gte: daysCount };
  }

  // 7. Pagination Cursor & Sort
  const limit = queryParams.limit || BUSINESS_CONFIG.DEFAULT_PAGE_LIMIT;
  const sortMode = queryParams.sort || 'recommended';
  let sortCriteria = { createdAt: -1, _id: -1 };
  if (sortMode === 'price_asc') {
    sortCriteria = { rentPerDayPaise: 1, createdAt: -1, _id: -1 };
  } else if (sortMode === 'price_desc') {
    sortCriteria = { rentPerDayPaise: -1, createdAt: -1, _id: -1 };
  } else if (sortMode === 'popular') {
    sortCriteria = { borrowCount: -1, ratingCount: -1, ratingAvg: -1, createdAt: -1, _id: -1 };
  } else if (sortMode === 'highest_rated' || sortMode === 'recommended') {
    sortCriteria = { ratingAvg: -1, ratingCount: -1, createdAt: -1, _id: -1 };
  }

  let skipOffset = 0;
  if (queryParams.cursor) {
    try {
      const decoded = JSON.parse(Buffer.from(queryParams.cursor, 'base64').toString('utf8'));
      if (typeof decoded.offset === 'number' && decoded.offset >= 0) {
        skipOffset = decoded.offset;
      } else if (decoded.createdAt && decoded._id && sortMode === 'recent') {
        filter.$and = filter.$and || [];
        filter.$and.push({
          $or: [
            { createdAt: { $lt: new Date(decoded.createdAt) } },
            {
              createdAt: new Date(decoded.createdAt),
              _id: { $lt: new mongoose.Types.ObjectId(decoded._id) },
            },
          ],
        });
      }
    } catch {
      // Invalid cursor ignored
    }
  }

  // 8. Date candidate query and refill loop (Rule 3)
  const requesterCoords = hasGeoQuery ? { lat: queryParams.lat, lng: queryParams.lng } : null;

  if (sortMode === 'nearest' && requesterCoords) {
    const allCandidates = await Item.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .limit(200)
      .populate('ownerId', 'name photoUrl trustScore ratingAvg ratingCount accountType');

    let candidateLockedIds = new Set();
    if (requestedDays.length > 0 && allCandidates.length > 0) {
      const lockedRecords = await ItemDayLock.find(
        {
          itemId: { $in: allCandidates.map((c) => c._id) },
          day: { $in: requestedDays },
        },
        'itemId',
      );
      candidateLockedIds = new Set(lockedRecords.map((r) => r.itemId.toString()));
    }

    const withDistances = allCandidates
      .filter((item) => !candidateLockedIds.has(item._id.toString()))
      .map((item) => {
        const coords = item.location?.coordinates;
        const dist = Array.isArray(coords)
          ? haversineDistanceMeters(requesterCoords.lat, requesterCoords.lng, coords[1], coords[0])
          : Number.MAX_SAFE_INTEGER;
        return { item, dist };
      })
      .sort((a, b) => a.dist - b.dist);

    const sliced = withDistances.slice(skipOffset, skipOffset + limit);
    const hasMoreNearest = withDistances.length > skipOffset + limit;
    return {
      items: sliced.map(({ item }) => formatItemResponse(item, requesterCoords)),
      nextCursor: hasMoreNearest
        ? Buffer.from(JSON.stringify({ offset: skipOffset + limit })).toString('base64')
        : null,
    };
  }

  const candidateBatchSize = limit * 2;
  const availableItems = [];
  let currentFilter = { ...filter };
  let loopSkip = skipOffset;
  let lastEvaluatedItem = null;
  let hasMore = true;

  while (availableItems.length < limit && hasMore) {
    const candidates = await Item.find(currentFilter)
      .sort(sortCriteria)
      .skip(sortMode === 'recent' ? 0 : loopSkip)
      .limit(candidateBatchSize)
      .populate('ownerId', 'name photoUrl trustScore ratingAvg ratingCount accountType');

    if (candidates.length === 0) {
      hasMore = false;
      break;
    }

    if (candidates.length < candidateBatchSize) {
      hasMore = false;
    }

    // Check date locks for all candidate items in one single query (Rule 3)
    let candidateLockedIds = new Set();
    if (requestedDays.length > 0) {
      const candidateIds = candidates.map((c) => c._id);
      const lockedRecords = await ItemDayLock.find(
        {
          itemId: { $in: candidateIds },
          day: { $in: requestedDays },
        },
        'itemId',
      );
      candidateLockedIds = new Set(lockedRecords.map((r) => r.itemId.toString()));
    }

    let consumed = 0;
    for (const item of candidates) {
      consumed += 1;
      lastEvaluatedItem = item;
      if (!candidateLockedIds.has(item._id.toString())) {
        availableItems.push(formatItemResponse(item, requesterCoords));
        if (availableItems.length === limit) {
          break;
        }
      }
    }
    loopSkip += consumed;

    if (hasMore && availableItems.length < limit && lastEvaluatedItem && sortMode === 'recent') {
      currentFilter = {
        ...filter,
        $and: [
          ...(filter.$and || []),
          {
            $or: [
              { createdAt: { $lt: lastEvaluatedItem.createdAt } },
              { createdAt: lastEvaluatedItem.createdAt, _id: { $lt: lastEvaluatedItem._id } },
            ],
          },
        ],
      };
    }
  }

  let nextCursor = null;
  if (lastEvaluatedItem && (hasMore || availableItems.length === limit)) {
    nextCursor = Buffer.from(
      JSON.stringify(
        sortMode === 'recent'
          ? {
              createdAt: lastEvaluatedItem.createdAt.toISOString(),
              _id: lastEvaluatedItem._id.toString(),
            }
          : { offset: loopSkip },
      ),
    ).toString('base64');
  }

  return {
    items: availableItems,
    nextCursor,
  };
}

/**
 * Returns item calendar availability per IST day for a requested month.
 * Strictly returns only free/taken per day without leaking booking information (Rule 11).
 */
export async function getItemAvailability(requesterUser, itemId, monthStr) {
  // 1. Month validation and range limits
  const currentMonth = getCurrentMonthIST();
  const diff = monthsDiff(currentMonth, monthStr);

  if (diff < 0) {
    throw new AppError(
      ERROR_CODES.VALIDATION_ERROR,
      'Cannot query availability for past months',
      400,
    );
  }
  if (diff > BUSINESS_CONFIG.AVAILABILITY_MAX_MONTHS_AHEAD) {
    throw new AppError(
      ERROR_CODES.VALIDATION_ERROR,
      `Cannot query availability more than ${BUSINESS_CONFIG.AVAILABILITY_MAX_MONTHS_AHEAD} months in advance`,
      400,
    );
  }

  // 2. Item existence and visibility check
  const item = await Item.findById(itemId);
  if (!item || item.status === 'removed') {
    throw new AppError(ERROR_CODES.NOT_FOUND, 'Item not found', 404);
  }

  const isOwner = requesterUser && item.ownerId.toString() === requesterUser._id.toString();
  if (!isOwner) {
    if (item.status !== 'active') {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Item not found', 404);
    }
    const isMember = await Membership.exists({
      userId: requesterUser._id,
      communityId: { $in: item.communityIds },
      status: 'active',
    });
    if (!isMember) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Item not found', 404);
    }
  }

  // 3. Query locks for the month
  const { startDay, endDay, totalDays } = getMonthBounds(monthStr);
  const locks = await ItemDayLock.find({
    itemId: item._id,
    day: { $gte: startDay, $lte: endDay },
  });

  const lockByDayMap = new Map(locks.map((l) => [l.day, l]));
  const todayIST = getTodayIST();

  const days = [];
  for (let d = 1; d <= totalDays; d++) {
    const dayStr = `${monthStr}-${String(d).padStart(2, '0')}`;
    const isPast = dayStr < todayIST;
    const lock = lockByDayMap.get(dayStr);

    const entry = {
      day: dayStr,
      status: isPast || lock ? 'taken' : 'free',
    };
    if (isOwner) {
      entry.lockType = isPast ? 'past' : lock ? (lock.bookingId ? 'booked' : 'manual') : 'free';
    }
    days.push(entry);
  }

  return {
    month: monthStr,
    days,
  };
}

/**
 * Expands and validates owner-provided dates or from/to range in IST.
 *
 * @param {{ dates?: string[], from?: string, to?: string }} input
 * @returns {string[]} Sorted, deduplicated YYYY-MM-DD strings
 */
function resolveAndValidateOwnerDates({ dates, from, to }) {
  const rawSet = new Set();
  if (Array.isArray(dates)) {
    for (const d of dates) rawSet.add(d);
  }
  if (from && to) {
    const [sy, sm, sd] = from.split('-').map(Number);
    const [ey, em, ed] = to.split('-').map(Number);
    let cur = Date.UTC(sy, sm - 1, sd);
    const end = Date.UTC(ey, em - 1, ed);
    if (cur > end) {
      throw new AppError(ERROR_CODES.VALIDATION_ERROR, 'from date cannot be after to date', 400);
    }
    while (cur <= end) {
      const dt = new Date(cur);
      rawSet.add(
        `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
          dt.getUTCDate(),
        ).padStart(2, '0')}`,
      );
      cur += 86400_000;
    }
  }

  const targetDates = Array.from(rawSet).sort();
  if (targetDates.length === 0) {
    throw new AppError(ERROR_CODES.VALIDATION_ERROR, 'At least one date is required', 400);
  }
  if (targetDates.length > 180) {
    throw new AppError(
      ERROR_CODES.VALIDATION_ERROR,
      'Cannot modify more than 180 dates in a single request',
      400,
    );
  }

  const todayIST = getTodayIST();
  const currentMonth = getCurrentMonthIST();

  for (const dayStr of targetDates) {
    if (dayStr < todayIST) {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        `Cannot modify availability for past date: ${dayStr}`,
        400,
      );
    }
    const monthDiff = monthsDiff(currentMonth, dayStr.slice(0, 7));
    if (monthDiff > BUSINESS_CONFIG.AVAILABILITY_MAX_MONTHS_AHEAD) {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        `Cannot manage availability more than ${BUSINESS_CONFIG.AVAILABILITY_MAX_MONTHS_AHEAD} months in advance`,
        400,
      );
    }
  }

  return targetDates;
}

/**
 * Manually blocks dates (bookingId: null) for an item owned by the caller.
 * Rejects if any date in the range is locked by an active booking.
 *
 * @param {object} user
 * @param {string} itemId
 * @param {{ dates?: string[], from?: string, to?: string }} payload
 */
export async function blockItemDates(user, itemId, payload) {
  const targetDates = resolveAndValidateOwnerDates(payload);

  const item = await Item.findById(itemId);
  if (!item || item.status === 'removed') {
    throw new AppError(ERROR_CODES.NOT_FOUND, 'Item not found', 404);
  }
  if (item.ownerId.toString() !== user._id.toString()) {
    throw new AppError(
      ERROR_CODES.FORBIDDEN,
      'You do not have permission to manage availability for this item',
      403,
    );
  }

  return runInTransaction(async (session) => {
    const existingLocks = await ItemDayLock.find({
      itemId: item._id,
      day: { $in: targetDates },
    }).session(session);

    const hasBookingConflict = existingLocks.some((lock) => lock.bookingId !== null);
    if (hasBookingConflict) {
      throw new AppError(
        ERROR_CODES.CONFLICT,
        'Cannot block dates reserved by an active booking',
        409,
      );
    }

    const existingDays = new Set(existingLocks.map((l) => l.day));
    const toInsert = targetDates.filter((d) => !existingDays.has(d));

    if (toInsert.length > 0) {
      await ItemDayLock.insertMany(
        toInsert.map((day) => ({
          itemId: item._id,
          day,
          bookingId: null,
        })),
        { session },
      );
    }

    return { blockedDates: targetDates, addedCount: toInsert.length };
  });
}

/**
 * Unblocks manually blocked dates (where bookingId === null) for an item owned by the caller.
 * Never modifies or deletes booking-related locks.
 *
 * @param {object} user
 * @param {string} itemId
 * @param {{ dates?: string[], from?: string, to?: string }} payload
 */
export async function unblockItemDates(user, itemId, payload) {
  const targetDates = resolveAndValidateOwnerDates(payload);

  const item = await Item.findById(itemId);
  if (!item || item.status === 'removed') {
    throw new AppError(ERROR_CODES.NOT_FOUND, 'Item not found', 404);
  }
  if (item.ownerId.toString() !== user._id.toString()) {
    throw new AppError(
      ERROR_CODES.FORBIDDEN,
      'You do not have permission to manage availability for this item',
      403,
    );
  }

  return runInTransaction(async (session) => {
    const bookingLocks = await ItemDayLock.find({
      itemId: item._id,
      day: { $in: targetDates },
      bookingId: { $ne: null },
    }).session(session);

    if (bookingLocks.length > 0) {
      throw new AppError(
        ERROR_CODES.CONFLICT,
        'Cannot unblock dates reserved by an active booking',
        409,
      );
    }

    const res = await ItemDayLock.deleteMany(
      {
        itemId: item._id,
        day: { $in: targetDates },
        bookingId: null,
      },
      { session },
    );

    return { unblockedDates: targetDates, removedCount: res.deletedCount || 0 };
  });
}

/**
 * Returns all listings owned by the authenticated user.
 */
export async function getUserItems(userId) {
  const items = await Item.find({
    ownerId: userId,
    status: { $ne: 'removed' },
  }).sort({ createdAt: -1 });

  return items.map((item) => formatItemResponse(item));
}

/**
 * Cleanup hook when an owner leaves or is removed from a community (Rule 12).
 * Removes the community from their items; pauses items with no active communities left
 * unless an active booking is currently underway.
 */
export async function handleCommunityMembershipLoss(userId, communityId, session = null) {
  const items = await Item.find({
    ownerId: userId,
    communityIds: communityId,
    status: { $ne: 'removed' },
  }).session(session);

  for (const item of items) {
    item.communityIds = item.communityIds.filter(
      (cId) => cId.toString() !== communityId.toString(),
    );

    if (item.communityIds.length === 0) {
      const activeBooking = await hasActiveBookings(item._id, session);
      if (!activeBooking) {
        item.status = 'paused';
      }
    }

    await item.save({ session });
  }
}
