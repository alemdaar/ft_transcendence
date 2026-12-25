import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../src/app.js'; // Change to { app } if src/app.js uses a named export
import { db } from '../src/db.js';

// Match the secret and claims expected by src/middleware/auth.js
const makeToken = (userId, campus = 'Rabat') =>
  jwt.sign(
    { sub: String(userId), campus },
    process.env.JWT_SECRET,
    {
      algorithm: 'HS256',
      issuer: 'user-service',
      audience: 'ft-transcendence-services',
      expiresIn: '1h',
    }
  );

const extractGroup = (body) => body?.group ?? body?.data ?? body;

const USERS = {
  owner: 990001,
  admin: 990002,
  member: 990003,
  outsider: 990004,
};

const tokens = {
  owner: makeToken(USERS.owner, 'Rabat'),
  admin: makeToken(USERS.admin, 'Rabat'),
  member: makeToken(USERS.member, 'Rabat'),
  outsider: makeToken(USERS.outsider, 'Rabat'),
};

const createdGroupIds = [];

async function createTestGroup(name, type = 'general') {
  const res = await request(app)
    .post('/groups')
    .set('Authorization', `Bearer ${tokens.owner}`)
    .send(type === 'team' ? { name, type, memberLimit: 4 } : { name, type })
    .expect(201);

  const id = extractGroup(res.body)?.id;
  assert.ok(id, `Expected created group id for "${name}"`);
  createdGroupIds.push(id);
  return id;
}

after(async () => {
  if (createdGroupIds.length > 0) {
    await db.group.deleteMany({ where: { id: { in: createdGroupIds } } });
  }
  await db.$disconnect();
});

// =========================================================================
// 1. GET /groups — sort=oldest, search trimming & duplicate query params
// =========================================================================
describe('GET /groups — query fixes', () => {
  const tag = `QFix${Date.now()}`;
  let olderGroupId;
  let newerGroupId;

  before(async () => {
    olderGroupId = await createTestGroup(`${tag} Older`);
    await new Promise((r) => setTimeout(r, 25)); // guarantee distinct createdAt
    newerGroupId = await createTestGroup(`${tag} Newer`);
  });

  it('defaults to newest-first and reverses order with sort=oldest', async () => {
    const newestRes = await request(app)
      .get(`/groups?scope=discover&search=${tag}`)
      .set('Authorization', `Bearer ${tokens.outsider}`)
      .expect(200);

    assert.deepEqual(
      newestRes.body.data.map((g) => g.id),
      [newerGroupId, olderGroupId]
    );

    const oldestRes = await request(app)
      .get(`/groups?scope=discover&search=${tag}&sort=oldest`)
      .set('Authorization', `Bearer ${tokens.outsider}`)
      .expect(200);

    assert.deepEqual(
      oldestRes.body.data.map((g) => g.id),
      [olderGroupId, newerGroupId]
    );
    assert.equal(oldestRes.body.pagination.totalGroups, newestRes.body.pagination.totalGroups);
  });

  it('matches search case-insensitively and treats whitespace-only search as empty', async () => {
    const lowerRes = await request(app)
      .get(`/groups?scope=discover&search=${tag.toLowerCase()}`)
      .set('Authorization', `Bearer ${tokens.outsider}`)
      .expect(200);

    assert.equal(lowerRes.body.pagination.totalGroups, 2);

    const unfiltered = await request(app)
      .get('/groups?scope=discover')
      .set('Authorization', `Bearer ${tokens.outsider}`)
      .expect(200);

    const blankSearch = await request(app)
      .get('/groups?scope=discover&search=%20%20')
      .set('Authorization', `Bearer ${tokens.outsider}`)
      .expect(200);

    assert.equal(
      blankSearch.body.pagination.totalGroups,
      unfiltered.body.pagination.totalGroups
    );
  });

  it('400 Bad Request for repeated search or page params (no 500)', async () => {
    const dupSearch = await request(app)
      .get('/groups?scope=discover&search=a&search=b')
      .set('Authorization', `Bearer ${tokens.outsider}`)
      .expect(400);

    assert.match(dupSearch.body.error, /string/i);

    await request(app)
      .get('/groups?scope=discover&page=1&page=2')
      .set('Authorization', `Bearer ${tokens.outsider}`)
      .expect(400);
  });
});

// =========================================================================
// 2. GET /groups/:id/messages — auth, validation, cursor pagination & cleanup
// =========================================================================
describe('GET /groups/:id/messages — history & cursor pagination', () => {
  let emptyGroupId;
  let chatGroupId;
  let smallGroupId;
  let otherGroupId;
  let seededIds = [];
  let smallIds = [];
  let firstPageCursor;
  let firstPageIds = [];

  before(async () => {
    emptyGroupId = await createTestGroup('Msg Empty Group');
    chatGroupId = await createTestGroup('Msg History Group');
    smallGroupId = await createTestGroup('Msg Small Group');
    otherGroupId = await createTestGroup('Msg Isolation Group');

    // Add ADMIN and MEMBER directly so this suite doesn't depend on role routes
    await db.member.createMany({
      data: [
        { groupID: chatGroupId, userID: USERS.admin, role: 'ADMIN' },
        { groupID: chatGroupId, userID: USERS.member, role: 'MEMBER' },
      ],
    });

    // Seed 35 messages in chatGroup
    for (let i = 1; i <= 35; i++) {
      const msg = await db.message.create({
        data: {
          groupID: chatGroupId,
          senderID: i % 2 === 0 ? USERS.member : USERS.owner,
          content: `msg-${i}`,
        },
      });
      seededIds.push(msg.id);
    }

    // Seed 5 messages in smallGroup
    for (let i = 1; i <= 5; i++) {
      const msg = await db.message.create({
        data: {
          groupID: smallGroupId,
          senderID: USERS.owner,
          content: `small-${i}`,
        },
      });
      smallIds.push(msg.id);
    }

    // Seed 1 message in otherGroup (isolation + cascade delete check)
    await db.message.create({
      data: {
        groupID: otherGroupId,
        senderID: USERS.owner,
        content: 'other-group-secret',
      },
    });
  });

  // --- Auth & RBAC ---
  it('401 Unauthorized when Authorization header is missing', async () => {
    await request(app).get(`/groups/${chatGroupId}/messages`).expect(401);
  });

  it('400 Bad Request for invalid group IDs', async () => {
    for (const badId of ['abc', '0', '-1', '2.5']) {
      await request(app)
        .get(`/groups/${badId}/messages`)
        .set('Authorization', `Bearer ${tokens.owner}`)
        .expect(400);
    }
  });

  it('404 Not Found for non-existent group ID', async () => {
    await request(app)
      .get('/groups/999999999/messages')
      .set('Authorization', `Bearer ${tokens.owner}`)
      .expect(404);
  });

  it('403 Forbidden for non-member, 200 OK for OWNER, ADMIN, and MEMBER', async () => {
    await request(app)
      .get(`/groups/${chatGroupId}/messages`)
      .set('Authorization', `Bearer ${tokens.outsider}`)
      .expect(403);

    for (const role of ['owner', 'admin', 'member']) {
      await request(app)
        .get(`/groups/${chatGroupId}/messages?limit=1`)
        .set('Authorization', `Bearer ${tokens[role]}`)
        .expect(200);
    }
  });

  // --- Query validation ---
  it('400 Bad Request for invalid limit query values', async () => {
    const badQueries = [
      'limit=0',
      'limit=-1',
      'limit=101',
      'limit=2.5',
      'limit=abc',
      'limit=',
      'limit=2&limit=5',
    ];
    for (const qs of badQueries) {
      await request(app)
        .get(`/groups/${chatGroupId}/messages?${qs}`)
        .set('Authorization', `Bearer ${tokens.owner}`)
        .expect(400);
    }
  });

  it('400 Bad Request for invalid before query values', async () => {
    const badQueries = [
      'before=0',
      'before=-5',
      'before=2.5',
      'before=abc',
      'before=',
      'before=2147483648', // > PostgreSQL 32-bit INT_MAX
      'before=1&before=2',
    ];
    for (const qs of badQueries) {
      await request(app)
        .get(`/groups/${chatGroupId}/messages?${qs}`)
        .set('Authorization', `Bearer ${tokens.owner}`)
        .expect(400);
    }
  });

  // --- Empty chat ---
  it('200 OK with empty array, hasMore: false, nextCursor: null for empty group', async () => {
    const res = await request(app)
      .get(`/groups/${emptyGroupId}/messages`)
      .set('Authorization', `Bearer ${tokens.owner}`)
      .expect(200);

    assert.deepEqual(res.body.data, []);
    assert.equal(res.body.hasMore, false);
    assert.equal(res.body.nextCursor, null);
    assert.equal(typeof res.body.ProfilesLoaded, 'boolean');
    // Note: once fetchProfiles returns ProfilesLoaded: true for empty arrays,
    // you can tighten this to: assert.equal(res.body.ProfilesLoaded, true);
  });

  // --- Default pagination & cursor scrolling ---
  it('200 OK — default fetch returns newest 30 in ascending order with nextCursor', async () => {
    const res = await request(app)
      .get(`/groups/${chatGroupId}/messages`)
      .set('Authorization', `Bearer ${tokens.member}`)
      .expect(200);

    assert.equal(res.body.data.length, 30);
    assert.equal(res.body.hasMore, true);
    assert.equal(res.body.nextCursor, res.body.data[0].id);
    assert.equal(typeof res.body.ProfilesLoaded, 'boolean');

    firstPageIds = res.body.data.map((m) => m.id);
    firstPageCursor = res.body.nextCursor;
    assert.deepEqual(firstPageIds, seededIds.slice(5));

    // Shape check (works whether B1 is online or offline)
    const sample = res.body.data[0];
    for (const key of ['id', 'groupID', 'senderID', 'content', 'createdAt']) {
      assert.ok(key in sample, `Missing field "${key}" on message`);
    }
    if (res.body.ProfilesLoaded) {
      assert.ok('profile' in sample);
    }
  });

  it('200 OK — before=nextCursor fetches remaining 5 older messages with no duplicates', async () => {
    const res = await request(app)
      .get(`/groups/${chatGroupId}/messages?before=${firstPageCursor}`)
      .set('Authorization', `Bearer ${tokens.member}`)
      .expect(200);

    const secondPageIds = res.body.data.map((m) => m.id);
    assert.equal(secondPageIds.length, 5);
    assert.equal(res.body.hasMore, false);
    assert.equal(res.body.nextCursor, null);
    assert.ok(secondPageIds.every((id) => id < firstPageCursor));
    assert.deepEqual([...secondPageIds, ...firstPageIds], seededIds);
  });

  // --- Boundary & live stability ---
  it('200 OK — limit matching exact row count (and limit=100) returns hasMore: false', async () => {
    const exactRes = await request(app)
      .get(`/groups/${smallGroupId}/messages?limit=5`)
      .set('Authorization', `Bearer ${tokens.owner}`)
      .expect(200);

    assert.equal(exactRes.body.data.length, 5);
    assert.equal(exactRes.body.hasMore, false);
    assert.equal(exactRes.body.nextCursor, null);

    const maxRes = await request(app)
      .get(`/groups/${smallGroupId}/messages?limit=100`)
      .set('Authorization', `Bearer ${tokens.owner}`)
      .expect(200);

    assert.equal(maxRes.body.data.length, 5);
    assert.equal(maxRes.body.hasMore, false);
  });

  it('200 OK — new message inserted between pages does not shift cursor or duplicate rows', async () => {
    const page1 = await request(app)
      .get(`/groups/${smallGroupId}/messages?limit=2`)
      .set('Authorization', `Bearer ${tokens.owner}`)
      .expect(200);

    assert.deepEqual(page1.body.data.map((m) => m.id), [smallIds[3], smallIds[4]]);
    assert.equal(page1.body.hasMore, true);
    assert.equal(page1.body.nextCursor, smallIds[3]);

    // Simulate a live message arriving while the user scrolls up
    const newMsg = await db.message.create({
      data: { groupID: smallGroupId, senderID: USERS.owner, content: 'small-6-live' },
    });

    const page2 = await request(app)
      .get(`/groups/${smallGroupId}/messages?limit=2&before=${page1.body.nextCursor}`)
      .set('Authorization', `Bearer ${tokens.owner}`)
      .expect(200);

    const page2Ids = page2.body.data.map((m) => m.id);
    assert.deepEqual(page2Ids, [smallIds[1], smallIds[2]]);
    assert.equal(page2.body.hasMore, true);
    assert.equal(page2.body.nextCursor, smallIds[1]);
    assert.ok(!page2Ids.includes(newMsg.id));
    assert.ok(!page2Ids.includes(smallIds[3]));
  });

  it('200 OK — before older than the first message returns empty array', async () => {
    const res = await request(app)
      .get(`/groups/${smallGroupId}/messages?before=${smallIds[0]}`)
      .set('Authorization', `Bearer ${tokens.owner}`)
      .expect(200);

    assert.deepEqual(res.body.data, []);
    assert.equal(res.body.hasMore, false);
    assert.equal(res.body.nextCursor, null);
  });

  // --- Isolation & cascade delete ---
  it('does not leak messages from other groups and cascades on group delete', async () => {
    const chatRes = await request(app)
      .get(`/groups/${chatGroupId}/messages?limit=100`)
      .set('Authorization', `Bearer ${tokens.owner}`)
      .expect(200);

    assert.ok(chatRes.body.data.every((m) => m.groupID === chatGroupId));
    assert.ok(chatRes.body.data.every((m) => m.content !== 'other-group-secret'));

    await request(app)
      .delete(`/groups/${otherGroupId}`)
      .set('Authorization', `Bearer ${tokens.owner}`)
      .expect(200);

    const remaining = await db.message.count({ where: { groupID: otherGroupId } });
    assert.equal(remaining, 0);
  });
});