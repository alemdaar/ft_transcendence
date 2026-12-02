import 'dotenv/config';
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../src/app.js';

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  throw new Error('JWT_SECRET is missing in .env');
}

// Sign mock B1 JWTs matching authenticate.js ({ sub, campus })
const signToken = (sub, campus = 'Rabat') =>
  jwt.sign({ sub: String(sub), campus }, JWT_SECRET, { expiresIn: '1h' });

// High user IDs so tests never collide with real user data
const OWNER_ID = 90001;
const STUDENT_RABAT_ID = 90002;
const STUDENT_RABAT_2_ID = 90003;
const OUTSIDER_TETOUAN_ID = 90004;
const STUDENT_RABAT_3_ID = 90005;

const ownerToken = signToken(OWNER_ID, 'Rabat');
const rabatStudentToken = signToken(STUDENT_RABAT_ID, 'Rabat');
const rabatStudent2Token = signToken(STUDENT_RABAT_2_ID, 'Rabat');
const tetouanToken = signToken(OUTSIDER_TETOUAN_ID, 'Tetouan');
const rabatStudent3Token = signToken(STUDENT_RABAT_3_ID, 'Rabat');

const extractGroup = (body) => body?.data ?? body?.group ?? body;

describe('B2 Groups Microservice — Full Endpoint Suite', () => {
  let generalGroupId;
  let teamGroupId;
  let secondRequestId;

  // Cleanly exit Node once all tests finish
  after(() => process.exit(0));

  // =========================================================================
  // 1. HEALTHCHECK MIDDLEWARE + JWT AUTHENTICATION
  // =========================================================================
  describe('Healthcheck & Auth Middleware', () => {
    it('passes healthcheck (DB reachable) and rejects missing Authorization header -> 401', async () => {
      const res = await request(app).get('/groups?scope=discover').expect(401);
      assert.equal(res.body.error, 'Authorization header missing');
    });

    it('rejects malformed Authorization header -> 401', async () => {
      const res = await request(app)
        .get('/groups?scope=discover')
        .set('Authorization', ownerToken)
        .expect(401);
      assert.equal(res.body.error, 'Invalid Authorization header');
    });

    it('rejects tampered JWT -> 401', async () => {
      const res = await request(app)
        .get('/groups?scope=discover')
        .set('Authorization', `Bearer ${ownerToken}tampered`)
        .expect(401);
      assert.equal(res.body.error, 'Invalid or expired token');
    });
  });

  // =========================================================================
  // 2. GROUP CREATION & ZOD VALIDATION (POST /groups)
  // =========================================================================
  describe('POST /groups — Creation & GroupSchema Validation', () => {
    it('400 Bad Request when name is shorter than 3 characters', async () => {
      const res = await request(app)
        .post('/groups')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'ab', type: 'general' })
        .expect(400);

      assert.ok(res.body?.error?.name);
    });

    it('400 Bad Request when team group omits memberLimit', async () => {
      const res = await request(app)
        .post('/groups')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'Team No Limit', type: 'team' })
        .expect(400);

      assert.ok(res.body?.error?.memberLimit);
    });

    it('400 Bad Request when general group includes memberLimit', async () => {
      const res = await request(app)
        .post('/groups')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'General With Limit', type: 'general', memberLimit: 4 })
        .expect(400);

      assert.ok(res.body?.error?.memberLimit);
    });

    it('201 Created — creates a valid general group', async () => {
      const res = await request(app)
        .post('/groups')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          name: 'Test General Hub',
          type: 'general',
          description: 'Automated test general group',
        })
        .expect(201);

      const group = extractGroup(res.body);
      assert.ok(group?.id);
      generalGroupId = group.id;
    });

    it('201 Created — creates a valid team group (memberLimit: 2)', async () => {
      const res = await request(app)
        .post('/groups')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          name: 'Test Rabat Team',
          type: 'team',
          description: 'Automated test team group',
          memberLimit: 2,
        })
        .expect(201);

      const group = extractGroup(res.body);
      assert.ok(group?.id);
      teamGroupId = group.id;
    });
  });

  // =========================================================================
  // 3. SCOPED DISCOVERY, SEARCH & CAMPUS ISOLATION (GET /groups)
  // =========================================================================
  describe('GET /groups — Scopes, Search & Campus Isolation', () => {
    it('400 Bad Request for invalid scope or negative page', async () => {
      await request(app)
        .get('/groups?scope=invalid')
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(400);

      await request(app)
        .get('/groups?scope=discover&page=-1')
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(400);
    });

    it('200 OK — scope=mine returns owner groups with pagination', async () => {
      const res = await request(app)
        .get('/groups?scope=mine')
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);

      assert.ok(Array.isArray(res.body?.data));
      assert.ok(res.body?.pagination);
      const ids = res.body.data.map((g) => g.id);
      assert.ok(ids.includes(generalGroupId));
      assert.ok(ids.includes(teamGroupId));
    });

    it('200 OK — Rabat student finds Rabat team group in discover', async () => {
      const res = await request(app)
        .get('/groups')
        .query({ scope: 'discover', type: 'team', search: 'Test Rabat Team' })
        .set('Authorization', `Bearer ${rabatStudentToken}`)
        .expect(200);

      const found = res.body.data.find((g) => g.id === teamGroupId);
      assert.ok(found);
    });

    it('200 OK — Tetouan student CANNOT see Rabat team group in discover', async () => {
      const res = await request(app)
        .get('/groups')
        .query({ scope: 'discover', type: 'team' })
        .set('Authorization', `Bearer ${tetouanToken}`)
        .expect(200);

      const found = res.body.data.find((g) => g.id === teamGroupId);
      assert.equal(found, undefined);
    });
  });

  // =========================================================================
  // 4. SINGLE GROUP DETAILS & MEMBER-ONLY ACCESS (GET /groups/:id)
  // =========================================================================
  describe('GET /groups/:id — Member-Only Access & Edge Cases', () => {
    it('400 Bad Request for non-numeric or negative ID', async () => {
      await request(app)
        .get('/groups/abc')
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(400);

      await request(app)
        .get('/groups/-5')
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(400);
    });

    it('404 Not Found for non-existent group ID', async () => {
      await request(app)
        .get('/groups/99999999')
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(404);
    });

    it('403 Forbidden when non-member from same campus requests general or team group', async () => {
      await request(app)
        .get(`/groups/${generalGroupId}`)
        .set('Authorization', `Bearer ${rabatStudentToken}`)
        .expect(403);

      await request(app)
        .get(`/groups/${teamGroupId}`)
        .set('Authorization', `Bearer ${rabatStudentToken}`)
        .expect(403);
    });

    it('403 Forbidden when non-member from another campus requests general or team group', async () => {
      await request(app)
        .get(`/groups/${generalGroupId}`)
        .set('Authorization', `Bearer ${tetouanToken}`)
        .expect(403);

      await request(app)
        .get(`/groups/${teamGroupId}`)
        .set('Authorization', `Bearer ${tetouanToken}`)
        .expect(403);
    });

    it('200 OK when group member (OWNER) requests their general and team groups', async () => {
      await request(app)
        .get(`/groups/${generalGroupId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);

      await request(app)
        .get(`/groups/${teamGroupId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);
    });
  });

  // =========================================================================
  // 5. INSTANT JOIN FOR GENERAL GROUPS (POST /groups/:id/join)
  // =========================================================================
  describe('POST /groups/:id/join — General Group Membership', () => {
    it('400 Bad Request when trying to instant-join a team group', async () => {
      await request(app)
        .post(`/groups/${teamGroupId}/join`)
        .set('Authorization', `Bearer ${rabatStudentToken}`)
        .expect(400);
    });

    it('201/200 — student joins general group and can now view GET /groups/:id', async () => {
      const res = await request(app)
        .post(`/groups/${generalGroupId}/join`)
        .set('Authorization', `Bearer ${rabatStudentToken}`);

      assert.ok([200, 201].includes(res.status));

      // Now that rabatStudentToken is a member, GET /groups/:id succeeds
      await request(app)
        .get(`/groups/${generalGroupId}`)
        .set('Authorization', `Bearer ${rabatStudentToken}`)
        .expect(200);
    });

    it('409 Conflict when student joins the same general group twice', async () => {
      await request(app)
        .post(`/groups/${generalGroupId}/join`)
        .set('Authorization', `Bearer ${rabatStudentToken}`)
        .expect(409);
    });
  });

  // =========================================================================
  // 6. TEAM JOIN REQUESTS, APPROVALS, REJECTIONS & CAPACITY
  // =========================================================================
  describe('Team Join Request Workflows & Capacity Enforcement', () => {
    it('blocks all join-request endpoints on general groups (team-only)', async () => {
      await request(app)
        .post(`/groups/${generalGroupId}/join-request`)
        .set('Authorization', `Bearer ${rabatStudent2Token}`)
        .expect(400);

      await request(app)
        .get(`/groups/${generalGroupId}/join-request`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(400);

      await request(app)
        .patch(`/groups/${generalGroupId}/join-request/1/approve`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(403);

      await request(app)
        .patch(`/groups/${generalGroupId}/join-request/1/reject`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(403);
    });

    it('403 Forbidden when Tetouan student requests Rabat team group', async () => {
      await request(app)
        .post(`/groups/${teamGroupId}/join-request`)
        .set('Authorization', `Bearer ${tetouanToken}`)
        .expect(403);
    });

    it('201 Created — two Rabat students submit join requests', async () => {
      await request(app)
        .post(`/groups/${teamGroupId}/join-request`)
        .set('Authorization', `Bearer ${rabatStudentToken}`)
        .expect(201);

      await request(app)
        .post(`/groups/${teamGroupId}/join-request`)
        .set('Authorization', `Bearer ${rabatStudent2Token}`)
        .expect(201);
    });

    it('409 Conflict when submitting duplicate pending request', async () => {
      await request(app)
        .post(`/groups/${teamGroupId}/join-request`)
        .set('Authorization', `Bearer ${rabatStudentToken}`)
        .expect(409);
    });

    it('403 Forbidden when non-owner/non-admin lists pending requests', async () => {
      await request(app)
        .get(`/groups/${teamGroupId}/join-request`)
        .set('Authorization', `Bearer ${rabatStudentToken}`)
        .expect(403);
    });

    it('200/201 — owner lists pending requests and approves first request', async () => {
      const res = await request(app)
        .get(`/groups/${teamGroupId}/join-request`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);

      assert.equal(typeof res.body?.ProfilesLoaded, 'boolean');
      assert.equal(res.body.data.length, 2);

      const firstReq = res.body.data.find((r) => Number(r.userID) === STUDENT_RABAT_ID);
      const secondReq = res.body.data.find((r) => Number(r.userID) === STUDENT_RABAT_2_ID);
      assert.ok(firstReq?.id && secondReq?.id);

      // Approving first request fills memberLimit (Owner + Student 1 = 2/2)
      const approveRes = await request(app)
        .patch(`/groups/${teamGroupId}/join-request/${firstReq.id}/approve`)
        .set('Authorization', `Bearer ${ownerToken}`);

      assert.ok([200, 201].includes(approveRes.status));
      secondRequestId = secondReq.id;
    });

    it('409 Conflict — approving second request fails because memberLimit (2) is reached', async () => {
      await request(app)
        .patch(`/groups/${teamGroupId}/join-request/${secondRequestId}/approve`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(409);
    });

    it('200 OK — owner rejects remaining pending request', async () => {
      await request(app)
        .patch(`/groups/${teamGroupId}/join-request/${secondRequestId}/reject`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);
    });
  });

  // =========================================================================
  // 7. MEMBERS LISTING (GET /groups/:id/members)
  // =========================================================================
  describe('GET /groups/:id/members', () => {
    it('200 OK — returns members list with ProfilesLoaded flag', async () => {
      const res = await request(app)
        .get(`/groups/${teamGroupId}/members`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);

      assert.equal(typeof res.body?.ProfilesLoaded, 'boolean');
      assert.equal(res.body.data.length, 2);
    });
  });

  // =========================================================================
  // 8. UPDATE GENERAL GROUP (PATCH /groups/:id)
  // =========================================================================
  describe('PATCH /groups/:id — Update General Group (Owner Only)', () => {
    let createdStandalone = false;

    before(async () => {
      // Allows running --test-name-pattern="PATCH /groups/:id" standalone
      if (!generalGroupId) {
        createdStandalone = true;
        const resGen = await request(app)
          .post('/groups')
          .set('Authorization', `Bearer ${ownerToken}`)
          .send({
            name: 'Test General Hub',
            type: 'general',
            description: 'Automated test general group',
          });
        generalGroupId = extractGroup(resGen.body).id;

        await request(app)
          .post(`/groups/${generalGroupId}/join`)
          .set('Authorization', `Bearer ${rabatStudentToken}`);
      }

      if (!teamGroupId) {
        const resTeam = await request(app)
          .post('/groups')
          .set('Authorization', `Bearer ${ownerToken}`)
          .send({
            name: 'Test Rabat Team',
            type: 'team',
            memberLimit: 2,
          });
        teamGroupId = extractGroup(resTeam.body).id;
      }
    });

    after(async () => {
      if (createdStandalone) {
        await request(app)
          .delete(`/groups/${generalGroupId}`)
          .set('Authorization', `Bearer ${ownerToken}`);
        await request(app)
          .delete(`/groups/${teamGroupId}`)
          .set('Authorization', `Bearer ${ownerToken}`);
      }
    });

    it('400 Bad Request for invalid group ID format', async () => {
      await request(app)
        .patch('/groups/abc')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'Valid Name' })
        .expect(400);

      await request(app)
        .patch('/groups/-1')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'Valid Name' })
        .expect(400);
    });

    it('404 Not Found when group does not exist', async () => {
      await request(app)
        .patch('/groups/99999999')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'Ghost Group' })
        .expect(404);
    });

    it('400 Bad Request for empty body, short name, or forbidden fields', async () => {
      await request(app)
        .patch(`/groups/${generalGroupId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({})
        .expect(400);

      await request(app)
        .patch(`/groups/${generalGroupId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'ab' })
        .expect(400);

      await request(app)
        .patch(`/groups/${generalGroupId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'Valid Name', memberLimit: 5 })
        .expect(400);

      await request(app)
        .patch(`/groups/${generalGroupId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ type: 'team' })
        .expect(400);
    });

    it('403 Forbidden when non-member or regular MEMBER tries to update general group', async () => {
      await request(app)
        .patch(`/groups/${generalGroupId}`)
        .set('Authorization', `Bearer ${tetouanToken}`)
        .send({ name: 'Hacked Name' })
        .expect(403);

      await request(app)
        .patch(`/groups/${generalGroupId}`)
        .set('Authorization', `Bearer ${rabatStudentToken}`)
        .send({ name: 'Member Edit Attempt' })
        .expect(403);
    });

    it('400 Bad Request when OWNER tries to update a team group', async () => {
      await request(app)
        .patch(`/groups/${teamGroupId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'Updated Team Name' })
        .expect(400);
    });

    it('200 OK — OWNER updates name only, clears description with null, and updates both', async () => {
      // 1. Update name only
      const resName = await request(app)
        .patch(`/groups/${generalGroupId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'Updated General Hub' })
        .expect(200);

      const group1 = extractGroup(resName.body);
      assert.equal(group1.name, 'Updated General Hub');
      assert.equal(group1.description, 'Automated test general group');
      assert.equal(group1.ownerID, undefined, 'ownerID must be omitted');

      // 2. Clear description with null
      const resClearDesc = await request(app)
        .patch(`/groups/${generalGroupId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ description: null })
        .expect(200);

      const group2 = extractGroup(resClearDesc.body);
      assert.equal(group2.name, 'Updated General Hub');
      assert.equal(group2.description, null);

      // 3. Update both name and description
      const resBoth = await request(app)
        .patch(`/groups/${generalGroupId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'Final General Hub', description: 'Fresh description' })
        .expect(200);

      const group3 = extractGroup(resBoth.body);
      assert.equal(group3.name, 'Final General Hub');
      assert.equal(group3.description, 'Fresh description');
    });
  });

  // =========================================================================
  // 9. GROUP DELETION & CLEANUP (DELETE /groups/:id)
  // =========================================================================
  describe('DELETE /groups/:id — Authorization & Cleanup', () => {
    it('403 Forbidden when non-owner tries to delete a group', async () => {
      await request(app)
        .delete(`/groups/${teamGroupId}`)
        .set('Authorization', `Bearer ${rabatStudentToken}`)
        .expect(403);
    });

    it('200 OK — owner deletes both test groups and cleans up database', async () => {
      await request(app)
        .delete(`/groups/${teamGroupId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);

      await request(app)
        .delete(`/groups/${generalGroupId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);
    });

    it('404 Not Found when fetching deleted group', async () => {
      await request(app)
        .get(`/groups/${teamGroupId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(404);
    });
  });

  // =========================================================================
  // 10. CONCURRENCY (RACE CONDITIONS) & STATE EDGE CASES
  // =========================================================================
  describe('Concurrency & State Edge Cases', () => {
    let raceGroupId;
    let otherGroupId;

    it('creates two isolated team groups for concurrency and cross-group checks', async () => {
      const resA = await request(app)
        .post('/groups')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'Race Condition Squad', type: 'team', memberLimit: 2 })
        .expect(201);
      raceGroupId = extractGroup(resA.body)?.id;
      assert.ok(raceGroupId, 'raceGroupId must be extracted from response');

      const resB = await request(app)
        .post('/groups')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'Other Rabat Squad', type: 'team', memberLimit: 3 })
        .expect(201);
      otherGroupId = extractGroup(resB.body)?.id;
      assert.ok(otherGroupId, 'otherGroupId must be extracted from response');
    });

    it('409 Conflict when group owner tries to submit a join request to their own group', async () => {
      await request(app)
        .post(`/groups/${raceGroupId}/join-request`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(409);
    });

    it('updates scope=pending and hides pending group from scope=discover', async () => {
      await request(app)
        .post(`/groups/${raceGroupId}/join-request`)
        .set('Authorization', `Bearer ${rabatStudentToken}`)
        .expect(201);

      await request(app)
        .post(`/groups/${raceGroupId}/join-request`)
        .set('Authorization', `Bearer ${rabatStudent2Token}`)
        .expect(201);

      // Should appear in scope=pending
      const pendingRes = await request(app)
        .get('/groups?scope=pending')
        .set('Authorization', `Bearer ${rabatStudentToken}`)
        .expect(200);
      assert.ok(pendingRes.body.data.some((g) => g.id === raceGroupId));

      // Should NOT appear in scope=discover while pending
      const discoverRes = await request(app)
        .get('/groups?scope=discover&type=team')
        .set('Authorization', `Bearer ${rabatStudentToken}`)
        .expect(200);
      assert.equal(
        discoverRes.body.data.find((g) => g.id === raceGroupId),
        undefined
      );
    });

    it('404 Not Found when approving a requestId under the wrong group URL', async () => {
      const listRes = await request(app)
        .get(`/groups/${raceGroupId}/join-request`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);

      const reqId = listRes.body.data[0].id;

      // Use otherGroupId in the URL with raceGroupId's requestId
      await request(app)
        .patch(`/groups/${otherGroupId}/join-request/${reqId}/approve`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(404);
    });

    it('prevents race condition when two approvals fire simultaneously for 1 remaining spot', async () => {
      const listRes = await request(app)
        .get(`/groups/${raceGroupId}/join-request`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);

      const [req1, req2] = listRes.body.data;

      // Fire both approvals at the exact same time
      const [res1, res2] = await Promise.all([
        request(app)
          .patch(`/groups/${raceGroupId}/join-request/${req1.id}/approve`)
          .set('Authorization', `Bearer ${ownerToken}`),
        request(app)
          .patch(`/groups/${raceGroupId}/join-request/${req2.id}/approve`)
          .set('Authorization', `Bearer ${ownerToken}`),
      ]);

      const statuses = [res1.status, res2.status].sort();
      assert.equal(statuses[1], 409, 'Second concurrent approval must fail with 409');
      assert.ok([200, 201].includes(statuses[0]), 'First concurrent approval must succeed');

      // Re-approving the already accepted request must fail
      const replay = await request(app)
        .patch(`/groups/${raceGroupId}/join-request/${req1.id}/approve`)
        .set('Authorization', `Bearer ${ownerToken}`);
      assert.ok([400, 404, 409].includes(replay.status));
    });

    it('200 OK with empty data array when page exceeds totalPages', async () => {
      const res = await request(app)
        .get('/groups?scope=discover&page=16000')
        .set('Authorization', `Bearer ${rabatStudentToken}`)
        .expect(200);

      assert.deepEqual(res.body.data, []);
      assert.equal(res.body.pagination.currentPage, 16000);
    });

    it('cleans up concurrency test groups', async () => {
      await request(app)
        .delete(`/groups/${raceGroupId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);

      await request(app)
        .delete(`/groups/${otherGroupId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);
    });
  });

 // =========================================================================
  // 11. LEAVE GROUP & REMOVE MEMBER (DELETE /groups/:id/members/:memberId)
  // =========================================================================
  describe('DELETE /groups/:id/members/:memberId — Leave Group & Remove Member', () => {
    let mgmtGeneralId;
    let mgmtTeamId;

    // Membership row primary keys (member.id)
    let genOwnerMemberId;
    let gm1Id; // Student 1 (ADMIN) in general group
    let gm2Id; // Student 2 (ADMIN) in general group
    let gm3Id; // Student 3 (MEMBER) in general group

    let tm1Id; // Student 1 (ADMIN) in team group
    let tm2Id; // Student 2 (MEMBER) in team group

    const assertErrorString = (res) => {
      assert.equal(typeof res.body?.error, 'string');
      assert.ok(res.body.error.trim().length > 0);
    };

    const assertSuccessMessage = (res) => {
      assert.equal(typeof res.body?.message, 'string');
      assert.ok(res.body.message.trim().length > 0);
    };

    it('sets up a general group and a team group and captures membership row IDs', async () => {
      // 1. Create general group (ADMIN_MAX = 3)
      const resGen = await request(app)
        .post('/groups')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'Leave/Kick General', type: 'general' })
        .expect(201);
      mgmtGeneralId = extractGroup(resGen.body).id;

      // Students 1, 2, and 3 join general group
      for (const token of [rabatStudentToken, rabatStudent2Token, rabatStudent3Token]) {
        const joinRes = await request(app)
          .post(`/groups/${mgmtGeneralId}/join`)
          .set('Authorization', `Bearer ${token}`);
        assert.ok([200, 201].includes(joinRes.status));
      }

      // Fetch general group members to capture row primary keys (member.id)
      const genMembersRes = await request(app)
        .get(`/groups/${mgmtGeneralId}/members`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);

      genOwnerMemberId = genMembersRes.body.data.find((m) => Number(m.userID) === OWNER_ID)?.id;
      gm1Id = genMembersRes.body.data.find((m) => Number(m.userID) === STUDENT_RABAT_ID)?.id;
      gm2Id = genMembersRes.body.data.find((m) => Number(m.userID) === STUDENT_RABAT_2_ID)?.id;
      gm3Id = genMembersRes.body.data.find((m) => Number(m.userID) === STUDENT_RABAT_3_ID)?.id;
      assert.ok(genOwnerMemberId && gm1Id && gm2Id && gm3Id);

      // Promote Student 1 and Student 2 to ADMIN in general group
      await request(app)
        .patch(`/groups/${mgmtGeneralId}/members/${gm1Id}/role`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ role: 'ADMIN' })
        .expect(200);

      await request(app)
        .patch(`/groups/${mgmtGeneralId}/members/${gm2Id}/role`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ role: 'ADMIN' })
        .expect(200);

      // 2. Create team group (memberLimit: 3, ADMIN_MAX = 1)
      const resTeam = await request(app)
        .post('/groups')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'Leave/Kick Team', type: 'team', memberLimit: 3 })
        .expect(201);
      mgmtTeamId = extractGroup(resTeam.body).id;

      // Students 1 and 2 submit join requests and get approved
      for (const token of [rabatStudentToken, rabatStudent2Token]) {
        await request(app)
          .post(`/groups/${mgmtTeamId}/join-request`)
          .set('Authorization', `Bearer ${token}`)
          .expect(201);
      }

      const pendingRes = await request(app)
        .get(`/groups/${mgmtTeamId}/join-request`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);

      for (const reqItem of pendingRes.body.data) {
        const appRes = await request(app)
          .patch(`/groups/${mgmtTeamId}/join-request/${reqItem.id}/approve`)
          .set('Authorization', `Bearer ${ownerToken}`);
        assert.ok([200, 201].includes(appRes.status));
      }

      // Fetch team group members to capture row primary keys (member.id)
      const teamMembersRes = await request(app)
        .get(`/groups/${mgmtTeamId}/members`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);

      tm1Id = teamMembersRes.body.data.find((m) => Number(m.userID) === STUDENT_RABAT_ID)?.id;
      tm2Id = teamMembersRes.body.data.find((m) => Number(m.userID) === STUDENT_RABAT_2_ID)?.id;
      assert.ok(tm1Id && tm2Id);

      // Promote Student 1 to ADMIN in team group
      await request(app)
        .patch(`/groups/${mgmtTeamId}/members/${tm1Id}/role`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ role: 'ADMIN' })
        .expect(200);
    });

    it('400 Bad Request for invalid group :id or invalid :memberId', async () => {
      const badGroup = await request(app)
        .delete(`/groups/abc/members/${gm1Id}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(400);
      assertErrorString(badGroup);

      const badMember = await request(app)
        .delete(`/groups/${mgmtGeneralId}/members/abc`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(400);
      assertErrorString(badMember);
    });

    it('404 Not Found when group does not exist, row does not exist, or memberId belongs to another group', async () => {
      const noGroup = await request(app)
        .delete(`/groups/99999999/members/${gm1Id}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(404);
      assertErrorString(noGroup);

      const noMember = await request(app)
        .delete(`/groups/${mgmtGeneralId}/members/99999999`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(404);
      assertErrorString(noMember);

      // Cross-group row ID check: tm2Id exists, but belongs to mgmtTeamId, not mgmtGeneralId
      const wrongGroup = await request(app)
        .delete(`/groups/${mgmtGeneralId}/members/${tm2Id}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(404);
      assertErrorString(wrongGroup);
    });

    it('403 Forbidden when caller is not a member of the group', async () => {
      const res = await request(app)
        .delete(`/groups/${mgmtGeneralId}/members/${gm3Id}`)
        .set('Authorization', `Bearer ${tetouanToken}`)
        .expect(403);
      assertErrorString(res);
    });

    it('400 Bad Request when OWNER tries to leave their own group', async () => {
      const res = await request(app)
        .delete(`/groups/${mgmtGeneralId}/members/${genOwnerMemberId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(400);
      assertErrorString(res);
    });

    it('403 Forbidden when regular MEMBER tries to kick OWNER or ADMIN', async () => {
      const kickOwner = await request(app)
        .delete(`/groups/${mgmtGeneralId}/members/${genOwnerMemberId}`)
        .set('Authorization', `Bearer ${rabatStudent3Token}`)
        .expect(403);
      assertErrorString(kickOwner);

      const kickAdmin = await request(app)
        .delete(`/groups/${mgmtGeneralId}/members/${gm1Id}`)
        .set('Authorization', `Bearer ${rabatStudent3Token}`)
        .expect(403);
      assertErrorString(kickAdmin);
    });

    it('403 Forbidden when ADMIN tries to kick OWNER or fellow ADMIN', async () => {
      const kickOwner = await request(app)
        .delete(`/groups/${mgmtGeneralId}/members/${genOwnerMemberId}`)
        .set('Authorization', `Bearer ${rabatStudentToken}`)
        .expect(403);
      assertErrorString(kickOwner);

      const kickPeerAdmin = await request(app)
        .delete(`/groups/${mgmtGeneralId}/members/${gm2Id}`)
        .set('Authorization', `Bearer ${rabatStudentToken}`)
        .expect(403);
      assertErrorString(kickPeerAdmin);
    });

    it('200 OK — ADMIN kicks MEMBER, ADMIN leaves self, and OWNER kicks remaining ADMIN in general group', async () => {
      // Admin 1 removes Student 3 (MEMBER)
      const kickMemberRes = await request(app)
        .delete(`/groups/${mgmtGeneralId}/members/${gm3Id}`)
        .set('Authorization', `Bearer ${rabatStudentToken}`)
        .expect(200);
      assertSuccessMessage(kickMemberRes);

      // Admin 2 leaves the general group
      const adminLeaveRes = await request(app)
        .delete(`/groups/${mgmtGeneralId}/members/${gm2Id}`)
        .set('Authorization', `Bearer ${rabatStudent2Token}`)
        .expect(200);
      assertSuccessMessage(adminLeaveRes);

      // Owner removes Admin 1
      const kickAdminRes = await request(app)
        .delete(`/groups/${mgmtGeneralId}/members/${gm1Id}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);
      assertSuccessMessage(kickAdminRes);

      // Verify only the owner remains in the general group
      const remainingRes = await request(app)
        .get(`/groups/${mgmtGeneralId}/members`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);
      assert.equal(remainingRes.body.data.length, 1);
      assert.equal(remainingRes.body.data[0].id, genOwnerMemberId);
    });

    it('200 OK — leaving or being kicked from a team group cleans up join_team and restores discover visibility', async () => {
      // Confirm team group is currently hidden from Student 2's discover feed
      const beforeDiscover = await request(app)
        .get('/groups?scope=discover&type=team')
        .set('Authorization', `Bearer ${rabatStudent2Token}`)
        .expect(200);
      assert.equal(
        beforeDiscover.body.data.find((g) => g.id === mgmtTeamId),
        undefined
      );

      // Student 2 (MEMBER) leaves the team group using their row id (tm2Id)
      const memberLeaveRes = await request(app)
        .delete(`/groups/${mgmtTeamId}/members/${tm2Id}`)
        .set('Authorization', `Bearer ${rabatStudent2Token}`)
        .expect(200);
      assertSuccessMessage(memberLeaveRes);

      // Team group must reappear in Student 2's discover feed
      const afterDiscover = await request(app)
        .get('/groups?scope=discover&type=team')
        .set('Authorization', `Bearer ${rabatStudent2Token}`)
        .expect(200);
      assert.ok(
        afterDiscover.body.data.find((g) => g.id === mgmtTeamId),
        'Member who left team group must see it in discover again'
      );

      // Student 2 can submit a fresh join request without hitting duplicate/stale errors
      await request(app)
        .post(`/groups/${mgmtTeamId}/join-request`)
        .set('Authorization', `Bearer ${rabatStudent2Token}`)
        .expect(201);

      // Owner kicks Admin 1 from the team group using tm1Id
      const kickTeamAdminRes = await request(app)
        .delete(`/groups/${mgmtTeamId}/members/${tm1Id}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);
      assertSuccessMessage(kickTeamAdminRes);

      // Verify only the owner remains in the team group
      const remainingTeamRes = await request(app)
        .get(`/groups/${mgmtTeamId}/members`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);
      assert.equal(remainingTeamRes.body.data.length, 1);
      assert.equal(Number(remainingTeamRes.body.data[0].userID), OWNER_ID);
    });

    it('cleans up management test groups', async () => {
      await request(app)
        .delete(`/groups/${mgmtGeneralId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);

      await request(app)
        .delete(`/groups/${mgmtTeamId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);
    });
  });
});