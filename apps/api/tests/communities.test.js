import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { setupTestDB, teardownTestDB, clearTestDB } from './setup/dbTestHelper.js';
import User from '../src/models/User.js';
import Community from '../src/models/Community.js';
import Membership from '../src/models/Membership.js';
import AuditLog from '../src/models/AuditLog.js';
import Block from '../src/models/Block.js';
import { Item, Booking } from '@borrowloop/server-core';
import { hashPassword } from '../src/common/crypto.js';
import { signAccessToken } from '../src/common/jwt.js';
import { BUSINESS_CONFIG } from '@borrowloop/shared';

describe('Communities and Location (Phase 2)', () => {
  let ownerUser;
  let ownerToken;
  let memberUser;
  let memberToken;
  let adminUser;
  let adminPortalToken;

  beforeAll(async () => {
    await setupTestDB();
    await Community.init();
    await Membership.init();
  }, 60000);

  afterAll(async () => {
    await teardownTestDB();
  });

  beforeEach(async () => {
    await clearTestDB();

    const passwordHash = await hashPassword('Password123!');

    // 1. Owner User
    ownerUser = await User.create({
      name: 'Owner Alice',
      email: 'owner@example.com',
      passwordHash,
      emailVerified: true,
      status: 'active',
      photoUrl: 'https://res.cloudinary.com/demo_cloud/image/upload/borrowloop/profiles/alice.jpg',
    });
    ownerToken = signAccessToken(
      { sub: ownerUser._id.toString(), role: 'user' },
      BUSINESS_CONFIG.TOKEN_AUDIENCES.USER,
    );

    // 2. Regular User
    memberUser = await User.create({
      name: 'Member Bob',
      email: 'bob@example.com',
      passwordHash,
      emailVerified: true,
      status: 'active',
      photoUrl: 'https://res.cloudinary.com/demo_cloud/image/upload/borrowloop/profiles/bob.jpg',
    });
    memberToken = signAccessToken(
      { sub: memberUser._id.toString(), role: 'user' },
      BUSINESS_CONFIG.TOKEN_AUDIENCES.USER,
    );

    // 3. Admin User
    adminUser = await User.create({
      name: 'Admin System',
      email: 'admin@borrowloop.test',
      passwordHash,
      role: 'admin',
      status: 'active',
      emailVerified: true,
    });
    adminPortalToken = signAccessToken(
      { sub: adminUser._id.toString(), role: 'admin' },
      BUSINESS_CONFIG.TOKEN_AUDIENCES.PORTAL,
    );
  });

  describe('Creation, Validation & Limits', () => {
    it('creates a community in a transaction, setting creator as active owner', async () => {
      const res = await request(app)
        .post('/v1/communities')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          name: 'Indiranagar Borrowers',
          description: 'A cozy neighborhood sharing circle.',
          type: 'public',
          city: 'Bengaluru',
          location: { type: 'Point', coordinates: [77.641234, 12.978912] },
        });

      expect(res.status).toBe(201);
      expect(res.body.community.name).toBe('Indiranagar Borrowers');
      expect(res.body.community.memberCount).toBe(1);
      // Coordinates rounded to 2 decimals (~1.1 km)
      expect(res.body.community.location.coordinates).toEqual([77.64, 12.98]);

      const membership = await Membership.findOne({
        communityId: res.body.community._id,
        userId: ownerUser._id,
      });
      expect(membership).not.toBeNull();
      expect(membership.role).toBe('owner');
      expect(membership.status).toBe('active');
    });

    it('rejects reserved names and duplicate names', async () => {
      const reservedRes = await request(app)
        .post('/v1/communities')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          name: 'admin',
          type: 'public',
          city: 'Bengaluru',
          location: { type: 'Point', coordinates: [77.59, 12.97] },
        });
      expect(reservedRes.status).toBe(400);

      await request(app)
        .post('/v1/communities')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          name: 'Campus Circle',
          type: 'public',
          city: 'Bengaluru',
          location: { type: 'Point', coordinates: [77.59, 12.97] },
        });

      const duplicateRes = await request(app)
        .post('/v1/communities')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          name: 'campus circle', // Case-insensitive collision
          type: 'public',
          city: 'Bengaluru',
          location: { type: 'Point', coordinates: [77.59, 12.97] },
        });
      expect(duplicateRes.status).toBe(409);
    });
  });

  describe('Geospatial Query (2dsphere) & Privacy', () => {
    it('returns communities within radius sorted by distance with distance bands', async () => {
      // 1. Nearby (~1.5 km from [77.59, 12.97])
      await request(app)
        .post('/v1/communities')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          name: 'Central Bengaluru',
          type: 'public',
          city: 'Bengaluru',
          location: { type: 'Point', coordinates: [77.59, 12.98] },
        });

      // 2. Far away (~30 km away)
      await request(app)
        .post('/v1/communities')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          name: 'Distant Airport Loop',
          type: 'public',
          city: 'Bengaluru',
          location: { type: 'Point', coordinates: [77.71, 13.2] },
        });

      // Query within 10 km of [77.59, 12.97]
      const res = await request(app)
        .get('/v1/communities/nearby?lat=12.97&lng=77.59&radius=10000')
        .set('Authorization', `Bearer ${memberToken}`);

      expect(res.status).toBe(200);
      expect(res.body.communities).toHaveLength(1);
      expect(res.body.communities[0].name).toBe('Central Bengaluru');
      expect(res.body.communities[0]).toHaveProperty('distanceBand');
    });

    it('private communities hide description and exact location from non-members', async () => {
      const createRes = await request(app)
        .post('/v1/communities')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          name: 'Secret Society',
          description: 'Top secret hostel group.',
          type: 'private',
          city: 'Bengaluru',
          location: { type: 'Point', coordinates: [77.59, 12.97] },
        });

      const commId = createRes.body.community._id;

      // Outsider Bob inspects nearby
      const nearbyRes = await request(app)
        .get('/v1/communities/nearby?lat=12.97&lng=77.59')
        .set('Authorization', `Bearer ${memberToken}`);

      const secretInNearby = nearbyRes.body.communities.find((c) => c.id === commId);
      expect(secretInNearby).toBeDefined();
      expect(secretInNearby.name).toBe('Secret Society');
      expect(secretInNearby.description).toBeUndefined(); // Stripped
      expect(secretInNearby.location).toBeUndefined(); // Stripped

      // Outsider Bob inspects detail
      const detailRes = await request(app)
        .get(`/v1/communities/${commId}`)
        .set('Authorization', `Bearer ${memberToken}`);

      expect(detailRes.status).toBe(200);
      expect(detailRes.body.community.name).toBe('Secret Society');
      expect(detailRes.body.community.description).toBeUndefined();
    });
  });

  describe('Joining & Private Rules', () => {
    it('allows instant join on public community', async () => {
      const commRes = await request(app)
        .post('/v1/communities')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          name: 'Public Park Group',
          type: 'public',
          city: 'Bengaluru',
          location: { type: 'Point', coordinates: [77.59, 12.97] },
        });

      const commId = commRes.body.community._id;

      const joinRes = await request(app)
        .post(`/v1/communities/${commId}/join`)
        .set('Authorization', `Bearer ${memberToken}`);

      expect(joinRes.status).toBe(200);
      expect(joinRes.body.status).toBe('active');

      const updatedComm = await Community.findById(commId);
      expect(updatedComm.memberCount).toBe(2);
    });

    it('private community: instant join with valid invite code; pending request without code', async () => {
      const commRes = await request(app)
        .post('/v1/communities')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          name: 'Hostel Block A',
          type: 'private',
          city: 'Bengaluru',
          location: { type: 'Point', coordinates: [77.59, 12.97] },
        });

      const commId = commRes.body.community._id;
      const inviteCode = commRes.body.community.inviteCode;
      expect(inviteCode).toBeDefined();

      // Bob tries with wrong invite code
      const wrongCodeRes = await request(app)
        .post(`/v1/communities/${commId}/join`)
        .set('Authorization', `Bearer ${memberToken}`)
        .send({ inviteCode: 'WRONGCODE1' });
      expect(wrongCodeRes.status).toBe(403);

      // Bob requests to join without code -> creates pending request
      const reqRes = await request(app)
        .post(`/v1/communities/${commId}/join`)
        .set('Authorization', `Bearer ${memberToken}`);
      expect(reqRes.status).toBe(200);
      expect(reqRes.body.status).toBe('pending');

      // Owner approves Bob
      const approveRes = await request(app)
        .post(`/v1/communities/${commId}/requests/${memberUser._id}/approve`)
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(approveRes.status).toBe(200);

      const commAfter = await Community.findById(commId);
      expect(commAfter.memberCount).toBe(2);
    });

    it('enforces 24-hour cooldown after owner rejection', async () => {
      const commRes = await request(app)
        .post('/v1/communities')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          name: 'Private Club',
          type: 'private',
          city: 'Bengaluru',
          location: { type: 'Point', coordinates: [77.59, 12.97] },
        });
      const commId = commRes.body.community._id;

      // Bob requests
      await request(app)
        .post(`/v1/communities/${commId}/join`)
        .set('Authorization', `Bearer ${memberToken}`);

      // Owner rejects
      await request(app)
        .post(`/v1/communities/${commId}/requests/${memberUser._id}/reject`)
        .set('Authorization', `Bearer ${ownerToken}`);

      // Bob tries to request again immediately -> blocked by 24h cooldown
      const retryRes = await request(app)
        .post(`/v1/communities/${commId}/join`)
        .set('Authorization', `Bearer ${memberToken}`);
      expect(retryRes.status).toBe(403);
      expect(retryRes.body.error.message).toContain('Please wait');
    });

    it('owner removal marks member removed and blocks self-rejoin', async () => {
      const commRes = await request(app)
        .post('/v1/communities')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          name: 'Neighbourhood Circle',
          type: 'public',
          city: 'Bengaluru',
          location: { type: 'Point', coordinates: [77.59, 12.97] },
        });
      const commId = commRes.body.community._id;

      // Bob joins
      await request(app)
        .post(`/v1/communities/${commId}/join`)
        .set('Authorization', `Bearer ${memberToken}`);

      // Owner removes Bob
      const removeRes = await request(app)
        .delete(`/v1/communities/${commId}/members/${memberUser._id}`)
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(removeRes.status).toBe(200);

      // Bob attempts to rejoin -> strictly blocked
      const rejoinRes = await request(app)
        .post(`/v1/communities/${commId}/join`)
        .set('Authorization', `Bearer ${memberToken}`);
      expect(rejoinRes.status).toBe(403);
      expect(rejoinRes.body.error.message).toContain('removed by the community owner');
    });

    it('allows owner to transfer ownership to another active member', async () => {
      const commRes = await request(app)
        .post('/v1/communities')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          name: 'Handover Group',
          type: 'public',
          city: 'Bengaluru',
          location: { type: 'Point', coordinates: [77.59, 12.97] },
        });
      const commId = commRes.body.community._id;

      // Bob joins
      await request(app)
        .post(`/v1/communities/${commId}/join`)
        .set('Authorization', `Bearer ${memberToken}`);

      // Transfer to Bob
      const transferRes = await request(app)
        .post(`/v1/communities/${commId}/transfer-owner`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ newOwnerId: memberUser._id.toString() });
      expect(transferRes.status).toBe(200);

      const commUpdated = await Community.findById(commId);
      expect(commUpdated.ownerId.toString()).toBe(memberUser._id.toString());
    });
  });

  describe('Admin Suspension & Audit Log (Rule 10)', () => {
    it('admin suspends community using portal token and writes an audit log', async () => {
      const commRes = await request(app)
        .post('/v1/communities')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          name: 'Suspicious Group',
          type: 'public',
          city: 'Bengaluru',
          location: { type: 'Point', coordinates: [77.59, 12.97] },
        });
      const commId = commRes.body.community._id;

      // Admin suspends via portal
      const suspendRes = await request(app)
        .post(`/v1/admin/communities/${commId}/suspend`)
        .set('Authorization', `Bearer ${adminPortalToken}`);
      expect(suspendRes.status).toBe(200);

      const commInDb = await Community.findById(commId);
      expect(commInDb.status).toBe('suspended');

      // Verify audit log entry
      const auditLog = await AuditLog.findOne({
        action: 'COMMUNITY_SUSPEND',
        targetId: commId,
      });
      expect(auditLog).not.toBeNull();
      expect(auditLog.actorRole).toBe('admin');
      expect(auditLog.before.status).toBe('active');
      expect(auditLog.after.status).toBe('suspended');

      // Suspended community is excluded from public nearby queries
      const nearbyRes = await request(app).get('/v1/communities/nearby?lat=12.97&lng=77.59');
      const found = nearbyRes.body.communities.find((c) => c.id === commId);
      expect(found).toBeUndefined();
    });
  });

  describe('Members List & Block Privacy (Rule 14)', () => {
    it('hides blocked users from the members list', async () => {
      const commRes = await request(app)
        .post('/v1/communities')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          name: 'Social Club',
          type: 'public',
          city: 'Bengaluru',
          location: { type: 'Point', coordinates: [77.59, 12.97] },
        });
      const commId = commRes.body.community._id;

      // Bob joins
      await request(app)
        .post(`/v1/communities/${commId}/join`)
        .set('Authorization', `Bearer ${memberToken}`);

      // Bob blocks Alice (the owner)
      await Block.create({ blockerId: memberUser._id, blockedId: ownerUser._id });

      // Alice requests members list: Bob should be hidden because Bob blocked Alice!
      const membersRes = await request(app)
        .get(`/v1/communities/${commId}/members`)
        .set('Authorization', `Bearer ${ownerToken}`);

      expect(membersRes.status).toBe(200);
      const bobInList = membersRes.body.members.find(
        (m) => m.userId.toString() === memberUser._id.toString(),
      );
      expect(bobInList).toBeUndefined();
    });
  });

  describe('100-Parallel-Joins Race Test (Rule 14 / Concurrency)', () => {
    it('concurrently executes 100 parallel joins without drift in memberCount or duplicate memberships', async () => {
      const commRes = await request(app)
        .post('/v1/communities')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          name: 'Concurrency Stress Test Community',
          type: 'public',
          city: 'Bengaluru',
          location: { type: 'Point', coordinates: [77.59, 12.97] },
        });
      const commId = commRes.body.community._id;

      // Pre-create 100 users
      const numUsers = 100;
      const userDocs = [];
      for (let i = 0; i < numUsers; i++) {
        userDocs.push({
          name: `User ${i}`,
          email: `race_user_${i}_${Date.now()}@test.com`,
          passwordHash: 'dummyhash',
          status: 'active',
          emailVerified: true,
        });
      }
      const insertedUsers = await User.insertMany(userDocs);

      // Execute 100 parallel joins
      const joinPromises = insertedUsers.map((u) => {
        const uToken = signAccessToken(
          { sub: u._id.toString(), role: 'user' },
          BUSINESS_CONFIG.TOKEN_AUDIENCES.USER,
        );
        return request(app)
          .post(`/v1/communities/${commId}/join`)
          .set('Authorization', `Bearer ${uToken}`);
      });

      const results = await Promise.all(joinPromises);

      // Verify all succeeded with 200 OK
      for (const res of results) {
        expect(res.status).toBe(200);
        expect(res.body.status).toBe('active');
      }

      // Check database state
      const finalComm = await Community.findById(commId);
      const activeMembershipsCount = await Membership.countDocuments({
        communityId: commId,
        status: 'active',
      });

      // 1 owner + 100 new members = 101 members exactly
      expect(activeMembershipsCount).toBe(101);
      expect(finalComm.memberCount).toBe(101);
    }, 90000);
  });

  describe('GET /v1/communities/mine', () => {
    it('returns active joined communities across any city and requires auth', async () => {
      const unauthRes = await request(app).get('/v1/communities/mine');
      expect(unauthRes.status).toBe(401);

      const jaipurRes = await request(app)
        .post('/v1/communities')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          name: 'Jaipur Makers',
          type: 'public',
          city: 'Jaipur',
          location: { type: 'Point', coordinates: [75.7873, 26.9124] },
        });
      expect(jaipurRes.status).toBe(201);
      const jaipurId = jaipurRes.body.community._id;

      await request(app)
        .post(`/v1/communities/${jaipurId}/join`)
        .set('Authorization', `Bearer ${memberToken}`);

      const mineRes = await request(app)
        .get('/v1/communities/mine')
        .set('Authorization', `Bearer ${memberToken}`);

      expect(mineRes.status).toBe(200);
      expect(mineRes.body.communities).toHaveLength(1);
      expect(mineRes.body.communities[0]._id).toBe(jaipurId);
      expect(mineRes.body.communities[0].city).toBe('Jaipur');
      expect(mineRes.body.communities[0].membershipStatus).toBe('active');
    });
  });

  describe('Extended Community Creation, Stats, Items, Edit & Privacy', () => {
    it('creates community with category, cover, location, rules, maxMembers; enforces admin edit, stats, and private access', async () => {
      // 1. Create public community with full metadata
      const createRes = await request(app)
        .post('/v1/communities')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          name: 'JKLU Robotics Club',
          description: 'Sharing robotics kits, sensors, and lab equipment on campus.',
          category: 'College / University',
          coverImageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/cover.jpg',
          country: 'India',
          state: 'Rajasthan',
          city: 'Jaipur',
          locality: 'Mahapura',
          pinCode: '302026',
          formattedAddress: 'Mahapura, Jaipur, Rajasthan, India',
          placeId: 'ChIJTestPlaceId123',
          type: 'public',
          membershipApproval: 'auto',
          rules: '1. Return sensors intact.\n2. Meet at Innovation Lab.',
          maxMembers: 2,
          location: { type: 'Point', coordinates: [75.65, 26.83] },
        });
      expect(createRes.status).toBe(201);
      const commId = createRes.body.community._id;
      expect(createRes.body.community.category).toBe('College / University');
      expect(createRes.body.community.maxMembers).toBe(2);

      // 2. Detail includes real stats, rules, and owner role
      const detailRes = await request(app)
        .get(`/v1/communities/${commId}`)
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(detailRes.status).toBe(200);
      expect(detailRes.body.community.userRole).toBe('owner');
      expect(detailRes.body.community.stats).toEqual({
        totalMembers: 1,
        totalItems: 0,
        successfulBorrowings: 0,
      });
      expect(detailRes.body.community.rules).toContain('Return sensors intact');
      expect(detailRes.body.community.pinCode).toBe('302026');
      expect(detailRes.body.community.formattedAddress).toBe('Mahapura, Jaipur, Rajasthan, India');
      expect(detailRes.body.community.placeId).toBe('ChIJTestPlaceId123');

      // 3. Invalid ID returns 404 gracefully
      const invalidRes = await request(app).get('/v1/communities/not-a-valid-id');
      expect(invalidRes.status).toBe(404);

      // 4. Non-owner cannot edit community (403)
      const nonOwnerPatch = await request(app)
        .patch(`/v1/communities/${commId}`)
        .set('Authorization', `Bearer ${memberToken}`)
        .send({ description: 'Unauthorized edit attempt' });
      expect(nonOwnerPatch.status).toBe(403);

      // 5. Owner can edit community including location metadata
      const ownerPatch = await request(app)
        .patch(`/v1/communities/${commId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          type: 'private',
          rules: 'Updated campus lab rules.',
          pinCode: '302017',
          formattedAddress: 'Malviya Nagar, Jaipur, Rajasthan, India',
          placeId: 'ChIJUpdatedPlaceId456',
          location: { type: 'Point', coordinates: [75.814, 26.854] },
        });
      expect(ownerPatch.status).toBe(200);
      expect(ownerPatch.body.community.type).toBe('private');
      expect(ownerPatch.body.community.rules).toBe('Updated campus lab rules.');
      expect(ownerPatch.body.community.pinCode).toBe('302017');
      expect(ownerPatch.body.community.formattedAddress).toBe(
        'Malviya Nagar, Jaipur, Rajasthan, India',
      );
      expect(ownerPatch.body.community.placeId).toBe('ChIJUpdatedPlaceId456');
      expect(ownerPatch.body.community.location.coordinates).toEqual([75.81, 26.85]);

      // 6. Outsider cannot view private community rules or items
      const outsiderDetail = await request(app)
        .get(`/v1/communities/${commId}`)
        .set('Authorization', `Bearer ${memberToken}`);
      expect(outsiderDetail.status).toBe(200);
      expect(outsiderDetail.body.community.rules).toBeUndefined();
      expect(outsiderDetail.body.community.description).toBeUndefined();

      const outsiderItems = await request(app)
        .get(`/v1/communities/${commId}/items`)
        .set('Authorization', `Bearer ${memberToken}`);
      expect(outsiderItems.status).toBe(403);

      // 7. Member joins with invite code (reaches maxMembers=2), third user is blocked with 409
      const inviteCode = ownerPatch.body.community.inviteCode;
      const join2 = await request(app)
        .post(`/v1/communities/${commId}/join`)
        .set('Authorization', `Bearer ${memberToken}`)
        .send({ inviteCode });
      expect(join2.status).toBe(200);

      const thirdUser = await User.create({
        name: 'Third User',
        email: `third_${Date.now()}@test.com`,
        passwordHash: 'dummyhash',
        status: 'active',
        emailVerified: true,
      });
      const thirdToken = signAccessToken(
        { sub: thirdUser._id.toString(), role: 'user' },
        BUSINESS_CONFIG.TOKEN_AUDIENCES.USER,
      );
      const join3 = await request(app)
        .post(`/v1/communities/${commId}/join`)
        .set('Authorization', `Bearer ${thirdToken}`)
        .send({ inviteCode });
      expect(join3.status).toBe(409);
    });
  });

  describe('Phase 1 Community Management (Roles, Limits & Admin Permissions)', () => {
    it('allows creator to promote/demote admin, enforces maxMembers on approval, and protects creator', async () => {
      const createRes = await request(app)
        .post('/v1/communities')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          name: 'Phase 1 Management Circle',
          description: 'Testing admin roles and approval limits',
          type: 'public',
          membershipApproval: 'admin_approval',
          maxMembers: 2,
          city: 'Jaipur',
          locality: 'Bagru',
          location: { type: 'Point', coordinates: [75.65, 26.83] },
        });
      expect(createRes.status).toBe(201);
      const commId = createRes.body.community._id;

      // Member submits join request and is approved (reaches maxMembers=2)
      const req1 = await request(app)
        .post(`/v1/communities/${commId}/join`)
        .set('Authorization', `Bearer ${memberToken}`)
        .send({});
      expect(req1.status).toBe(200);
      expect(req1.body.status).toBe('pending');

      const approve1 = await request(app)
        .post(`/v1/communities/${commId}/requests/${memberUser._id}/approve`)
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(approve1.status).toBe(200);

      // Creator promotes memberUser to moderator (admin)
      const promoteRes = await request(app)
        .patch(`/v1/communities/${commId}/members/${memberUser._id}/role`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ role: 'moderator' });
      expect(promoteRes.status).toBe(200);
      expect(promoteRes.body.role).toBe('moderator');

      // Promoted admin cannot remove the original creator (403)
      const removeCreator = await request(app)
        .delete(`/v1/communities/${commId}/members/${ownerUser._id}`)
        .set('Authorization', `Bearer ${memberToken}`);
      expect(removeCreator.status).toBe(403);

      // Third user requests to join; promoted admin tries to approve when maxMembers=2 -> 409 Conflict
      const thirdUser = await User.create({
        name: 'Applicant Three',
        email: `applicant3_${Date.now()}@test.com`,
        passwordHash: 'dummyhash',
        status: 'active',
        emailVerified: true,
      });
      const thirdToken = signAccessToken(
        { sub: thirdUser._id.toString(), role: 'user' },
        BUSINESS_CONFIG.TOKEN_AUDIENCES.USER,
      );
      const req3 = await request(app)
        .post(`/v1/communities/${commId}/join`)
        .set('Authorization', `Bearer ${thirdToken}`)
        .send({});
      expect(req3.status).toBe(200);
      expect(req3.body.status).toBe('pending');

      const approveWhenFull = await request(app)
        .post(`/v1/communities/${commId}/requests/${thirdUser._id}/approve`)
        .set('Authorization', `Bearer ${memberToken}`);
      expect(approveWhenFull.status).toBe(409);

      // Promoted admin can reject request
      const reject3 = await request(app)
        .post(`/v1/communities/${commId}/requests/${thirdUser._id}/reject`)
        .set('Authorization', `Bearer ${memberToken}`);
      expect(reject3.status).toBe(200);

      // Ordinary member cannot promote anyone (403)
      const demoteRes = await request(app)
        .patch(`/v1/communities/${commId}/members/${memberUser._id}/role`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ role: 'member' });
      expect(demoteRes.status).toBe(200);

      const unauthPromote = await request(app)
        .patch(`/v1/communities/${commId}/members/${memberUser._id}/role`)
        .set('Authorization', `Bearer ${memberToken}`)
        .send({ role: 'moderator' });
      expect(unauthPromote.status).toBe(403);
    });
  });

  describe('Delete Community – Owner Only, Active Booking Protection & Data Preservation', () => {
    it('enforces creator-only deletion, blocks on active bookings, preserves history & shared items', async () => {
      // Create two communities owned by ownerUser
      const c1Res = await request(app)
        .post('/v1/communities')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          name: 'Delete Target Circle',
          description: 'Community created for testing safe owner-only deletion.',
          city: 'Jaipur',
          type: 'public',
          location: { type: 'Point', coordinates: [75.8, 26.9] },
        });
      expect(c1Res.status).toBe(201);
      const comm1Id = c1Res.body.community._id;

      const c2Res = await request(app)
        .post('/v1/communities')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          name: 'Surviving Shared Circle',
          description: 'Second community that shares an item with the first.',
          city: 'Jaipur',
          type: 'public',
          location: { type: 'Point', coordinates: [75.82, 26.92] },
        });
      expect(c2Res.status).toBe(201);
      const comm2Id = c2Res.body.community._id;

      // Member joins comm1 and is promoted to moderator/admin
      await request(app)
        .post(`/v1/communities/${comm1Id}/join`)
        .set('Authorization', `Bearer ${memberToken}`)
        .send({});

      // Ordinary member cannot delete (403)
      const memberDelete = await request(app)
        .delete(`/v1/communities/${comm1Id}`)
        .set('Authorization', `Bearer ${memberToken}`)
        .send({ confirmName: 'Delete Target Circle' });
      expect(memberDelete.status).toBe(403);

      // Promote member to moderator/admin -> still cannot delete (403)
      await request(app)
        .patch(`/v1/communities/${comm1Id}/members/${memberUser._id}/role`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ role: 'moderator' });

      const adminDelete = await request(app)
        .delete(`/v1/communities/${comm1Id}`)
        .set('Authorization', `Bearer ${memberToken}`)
        .send({ confirmName: 'Delete Target Circle' });
      expect(adminDelete.status).toBe(403);

      // Mismatched confirmName rejected by creator (400)
      const badConfirm = await request(app)
        .delete(`/v1/communities/${comm1Id}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ confirmName: 'Wrong Name' });
      expect(badConfirm.status).toBe(400);

      // Create an item shared across comm1 and comm2, plus an active booking on it
      const sharedItem = await Item.create({
        ownerId: ownerUser._id,
        title: 'DSLR Camera Kit',
        description: 'Camera shared across two communities for testing.',
        category: 'electronics_and_gadgets',
        condition: 'good',
        photos: ['https://res.cloudinary.com/demo/image/upload/v1/camera.jpg'],
        rentPerDayPaise: 50000,
        depositPaise: 100000,
        communityIds: [comm1Id, comm2Id],
        status: 'active',
        location: { type: 'Point', coordinates: [75.8, 26.9] },
      });

      const activeBooking = await Booking.create({
        itemId: sharedItem._id,
        borrowerId: memberUser._id,
        lenderId: ownerUser._id,
        communityId: comm1Id,
        startDate: '2026-12-10',
        endDate: '2026-12-12',
        days: 2,
        rentPaise: 100000,
        platformFeePaise: 5000,
        depositPaise: 100000,
        totalChargedPaise: 205000,
        expiresAt: new Date(Date.now() + 86400000),
        dueAt: new Date(Date.now() + 3 * 86400000),
        status: 'accepted',
      });

      // Active booking blocks deletion (409)
      const blockedDelete = await request(app)
        .delete(`/v1/communities/${comm1Id}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ confirmName: 'Delete Target Circle' });
      expect(blockedDelete.status).toBe(409);

      // Resolve booking to 'completed'
      activeBooking.status = 'completed';
      await activeBooking.save();

      // Creator deletes comm1 successfully
      const okDelete = await request(app)
        .delete(`/v1/communities/${comm1Id}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ confirmName: 'Delete Target Circle' });
      expect(okDelete.status).toBe(200);

      // Community is soft-deleted, hidden from discovery, and rejects new joins
      const dbComm = await Community.findById(comm1Id).lean();
      expect(dbComm.status).toBe('deleted');
      expect(dbComm.memberCount).toBe(0);

      const searchRes = await request(app).get('/v1/communities/search?q=Delete+Target+Circle');
      expect(searchRes.status).toBe(200);
      expect(searchRes.body.items.some((c) => String(c._id) === String(comm1Id))).toBe(false);

      const joinDeleted = await request(app)
        .post(`/v1/communities/${comm1Id}/join`)
        .set('Authorization', `Bearer ${memberToken}`)
        .send({});
      expect(joinDeleted.status).toBe(404);

      // Historical booking is preserved untouched
      const dbBooking = await Booking.findById(activeBooking._id).lean();
      expect(dbBooking).toBeTruthy();
      expect(dbBooking.status).toBe('completed');

      // Shared item is NOT deleted; only comm1Id was detached while comm2Id remains
      const dbItem = await Item.findById(sharedItem._id).lean();
      expect(dbItem).toBeTruthy();
      expect(dbItem.status).toBe('active');
      expect(dbItem.communityIds.map(String)).toEqual([comm2Id]);

      // Memberships were closed ('removed') without deleting historical membership docs
      const dbMemberships = await Membership.find({ communityId: comm1Id }).lean();
      expect(dbMemberships.length).toBeGreaterThanOrEqual(2);
      expect(dbMemberships.every((m) => m.status === 'removed')).toBe(true);
    });
  });
});
