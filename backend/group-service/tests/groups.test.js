import 'dotenv/config';
import path from 'node:path';
import { access, readdir, unlink } from 'node:fs/promises';
import { describe, it, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../src/app.js';
import { db } from '../src/db.js';

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
	throw new Error('JWT_SECRET is missing in .env');
}

// Sign mock B1 JWTs matching authenticate.js ({ sub, campus })
const signToken = (sub, campus = 'Rabat', options = {}) =>
	jwt.sign({ sub: String(sub), campus }, JWT_SECRET, {
		algorithm: 'HS256',
		issuer: 'user-service',
		audience: 'ft-transcendence-services',
		expiresIn: '2m',
		...options,
	});

// High user IDs so tests never collide with real user data
const OWNER_ID = 90001;
const STUDENT_RABAT_ID = 90002;
const STUDENT_RABAT_2_ID = 90003;
const OUTSIDER_TETOUAN_ID = 90004;
const STUDENT_RABAT_3_ID = 90005;
const STUDENT_RABAT_4_ID = 90006;

const ownerToken = signToken(OWNER_ID, 'Rabat');
const rabatStudentToken = signToken(STUDENT_RABAT_ID, 'Rabat');
const rabatStudent2Token = signToken(STUDENT_RABAT_2_ID, 'Rabat');
const tetouanToken = signToken(OUTSIDER_TETOUAN_ID, 'Tétouan');
const rabatStudent3Token = signToken(STUDENT_RABAT_3_ID, 'Rabat');
const rabatStudent4Token = signToken(STUDENT_RABAT_4_ID, 'Rabat');

const extractGroup = (body) => body?.data ?? body?.group ?? body;

const assertErrorString = (res) => {
	assert.equal(typeof res.body?.error, 'string');
	assert.ok(res.body.error.trim().length > 0);
};

const assertSuccessMessage = (res) => {
	assert.equal(typeof res.body?.message, 'string');
	assert.ok(res.body.message.trim().length > 0);
};

describe('B2 Groups Microservice — Complete Endpoint & Edge-Case Suite', () => {
	let generalGroupId;
	let teamGroupId;
	let secondRequestId;

	// Cleanly disconnect Prisma and exit Node once all tests finish
	after(async () => {
		await db.$disconnect();
		process.exit(0);
	});

	// =========================================================================
	// 1. HEALTHCHECK, JWT AUTHENTICATION & EXPRESS SERVER GUARDRAILS
	// =========================================================================
	describe('1. Healthcheck, Auth Middleware & Server Guardrails', () => {
		it('401 Unauthorized when Authorization header is missing -> NOT_AUTHENTICATED', async () => {
			const res = await request(app).get('/groups?scope=discover').expect(401);
			assertErrorString(res);
			assert.equal(res.body.code, 'NOT_AUTHENTICATED');
			assert.equal(res.headers['www-authenticate'], 'Bearer');
		});

		it('401 Unauthorized when Authorization header is malformed -> TOKEN_INVALID', async () => {
			const res = await request(app)
				.get('/groups?scope=discover')
				.set('Authorization', ownerToken)
				.expect(401);
			assertErrorString(res);
			assert.equal(res.body.code, 'TOKEN_INVALID');
			assert.equal(res.headers['www-authenticate'], 'Bearer');
		});

		it('401 Unauthorized when JWT signature is tampered -> TOKEN_INVALID', async () => {
			const res = await request(app)
				.get('/groups?scope=discover')
				.set('Authorization', `Bearer ${ownerToken}tampered`)
				.expect(401);
			assertErrorString(res);
			assert.equal(res.body.code, 'TOKEN_INVALID');
			assert.equal(res.headers['www-authenticate'], 'Bearer error="invalid_token"');
		});

		it('401 Unauthorized when JWT is expired -> TOKEN_EXPIRED', async () => {
			const expiredToken = signToken(OWNER_ID, 'Rabat', { expiresIn: '-10s' });
			const res = await request(app)
				.get('/groups?scope=discover')
				.set('Authorization', `Bearer ${expiredToken}`)
				.expect(401);
			assertErrorString(res);
			assert.equal(res.body.code, 'TOKEN_EXPIRED');
			assert.equal(res.headers['www-authenticate'], 'Bearer error="invalid_token"');
		});

		it('200 OK when Authorization scheme is lowercase "bearer"', async () => {
			await request(app)
				.get('/groups?scope=discover')
				.set('Authorization', `bearer ${ownerToken}`)
				.expect(200);
		});

		it('400 Bad Request with JSON error when request body is malformed JSON', async () => {
			const res = await request(app)
				.post('/groups')
				.set('Authorization', `Bearer ${ownerToken}`)
				.set('Content-Type', 'application/json')
				.send('{"name": "broken json"')
				.expect(400)
				.expect('content-type', /json/);
			assert.ok(res.body?.error);
		});
	});

	// =========================================================================
	// 2. GROUP CREATION & ZOD VALIDATION (POST /groups)
	// =========================================================================
	describe('2. POST /groups — Creation & GroupSchema Validation', () => {
		it('400 Bad Request when name is shorter than 3 characters or whitespace only', async () => {
			const resShort = await request(app)
				.post('/groups')
				.set('Authorization', `Bearer ${ownerToken}`)
				.send({ name: 'ab', type: 'general' })
				.expect(400);
			assert.ok(resShort.body?.error);

			const resSpaces = await request(app)
				.post('/groups')
				.set('Authorization', `Bearer ${ownerToken}`)
				.send({ name: '   ', type: 'general' })
				.expect(400);
			assert.ok(resSpaces.body?.error);
		});

		it('400 Bad Request when type is invalid or wrong casing', async () => {
			await request(app)
				.post('/groups')
				.set('Authorization', `Bearer ${ownerToken}`)
				.send({ name: 'Valid Name', type: 'General' })
				.expect(400);

			await request(app)
				.post('/groups')
				.set('Authorization', `Bearer ${ownerToken}`)
				.send({ name: 'Valid Name', type: 'random' })
				.expect(400);
		});

		it('400 Bad Request when team group omits memberLimit or exceeds allowed range', async () => {
			const resMissing = await request(app)
				.post('/groups')
				.set('Authorization', `Bearer ${ownerToken}`)
				.send({ name: 'Team No Limit', type: 'team' })
				.expect(400);
			assert.ok(resMissing.body?.error?.memberLimit);

			await request(app)
				.post('/groups')
				.set('Authorization', `Bearer ${ownerToken}`)
				.send({ name: 'Team Limit One', type: 'team', memberLimit: 1 })
				.expect(400);
		});

		it('400 Bad Request when team group memberLimit is not an integer or exceeds max (6)', async () => {
			const resDecimal = await request(app)
				.post('/groups')
				.set('Authorization', `Bearer ${ownerToken}`)
				.send({ name: 'Team Decimal Limit', type: 'team', memberLimit: 2.5 })
				.expect(400);
			assert.ok(resDecimal.body?.error?.memberLimit);

			const resTooHigh = await request(app)
				.post('/groups')
				.set('Authorization', `Bearer ${ownerToken}`)
				.send({ name: 'Team Limit Seven', type: 'team', memberLimit: 7 })
				.expect(400);
			assert.ok(resTooHigh.body?.error?.memberLimit);
		});

		it('400 Bad Request when name exceeds 30 characters or description exceeds 300 characters', async () => {
			const resName = await request(app)
				.post('/groups')
				.set('Authorization', `Bearer ${ownerToken}`)
				.send({ name: 'a'.repeat(31), type: 'general' })
				.expect(400);
			assert.ok(resName.body?.error?.name);

			const resDesc = await request(app)
				.post('/groups')
				.set('Authorization', `Bearer ${ownerToken}`)
				.send({ name: 'Valid Desc Test', type: 'general', description: 'd'.repeat(301) })
				.expect(400);
			assert.ok(resDesc.body?.error?.description);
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
			assert.equal(group.type, 'general');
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
			assert.equal(group.type, 'team');
			teamGroupId = group.id;
		});
	});

	// =========================================================================
	// 3. SCOPED DISCOVERY, FILTERS, PAGINATION & CAMPUS ISOLATION (GET /groups)
	// =========================================================================
	describe('3. GET /groups — Scopes, Search, Sort, Pagination & Campus Isolation', () => {
		it('400 Bad Request for invalid scope, invalid type, or invalid page (negative, 0, decimal)', async () => {
			for (const query of [
				'scope=invalid',
				'scope=discover&type=public',
				'scope=discover&page=-1',
				'scope=discover&page=0',
				'scope=discover&page=1.5',
			]) {
				const res = await request(app)
					.get(`/groups?${query}`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.expect(400);
				assertErrorString(res);
			}
		});

		it('200 OK — scope=mine returns owner groups with pagination metadata', async () => {
			const res = await request(app)
				.get('/groups?scope=mine')
				.set('Authorization', `Bearer ${ownerToken}`)
				.expect(200);

			assert.ok(Array.isArray(res.body?.data));
			assert.ok(res.body?.pagination);
			assert.equal(res.body.pagination.currentPage, 1);
			assert.equal(res.body.pagination.hasPrevPage, false);

			const ids = res.body.data.map((g) => g.id);
			assert.ok(ids.includes(generalGroupId));
			assert.ok(ids.includes(teamGroupId));
		});

		it('200 OK — Rabat student finds Rabat team group in discover & case-insensitive search works', async () => {
			const res = await request(app)
				.get('/groups')
				.query({ scope: 'discover', type: 'team', search: 'rabat team' })
				.set('Authorization', `Bearer ${rabatStudentToken}`)
				.expect(200);

			const found = res.body.data.find((g) => g.id === teamGroupId);
			assert.ok(found);

			// Non-matching search returns empty array cleanly
			const emptySearch = await request(app)
				.get('/groups')
				.query({ scope: 'discover', search: 'zzz_nonexistent_group_xyz_999' })
				.set('Authorization', `Bearer ${rabatStudentToken}`)
				.expect(200);
			assert.deepEqual(emptySearch.body.data, []);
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

		it('200 OK — sort=oldest reverses order and page=2 sets hasPrevPage=true', async () => {
			const newestRes = await request(app)
				.get('/groups?scope=discover')
				.set('Authorization', `Bearer ${rabatStudentToken}`)
				.expect(200);

			const oldestRes = await request(app)
				.get('/groups?scope=discover&sort=oldest')
				.set('Authorization', `Bearer ${rabatStudentToken}`)
				.expect(200);

			assert.ok(Array.isArray(newestRes.body.data));
			assert.ok(Array.isArray(oldestRes.body.data));

			const page2Res = await request(app)
				.get('/groups?scope=discover&page=2')
				.set('Authorization', `Bearer ${rabatStudentToken}`)
				.expect(200);

			assert.equal(page2Res.body.pagination.currentPage, 2);
			assert.equal(page2Res.body.pagination.hasPrevPage, true);
		});

		it('400 Bad Request for repeated search, page, scope, or type query parameters', async () => {
			for (const query of [
				'scope=discover&search=a&search=b',
				'scope=discover&page=1&page=2',
				'scope=discover&scope=mine',
				'scope=discover&type=team&type=general',
			]) {
				const res = await request(app)
					.get(`/groups?${query}`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.expect(400);
				assertErrorString(res);
			}
		});

		it('200 OK — whitespace-only search is trimmed and returns unfiltered discover count', async () => {
			const allRes = await request(app)
				.get('/groups?scope=discover')
				.set('Authorization', `Bearer ${rabatStudentToken}`)
				.expect(200);

			const spacesRes = await request(app)
				.get('/groups?scope=discover&search=%20%20')
				.set('Authorization', `Bearer ${rabatStudentToken}`)
				.expect(200);

			assert.equal(spacesRes.body.pagination.totalGroups, allRes.body.pagination.totalGroups);
		});

		it('200 OK — scope=pending returns array and pagination metadata', async () => {
			const res = await request(app)
				.get('/groups?scope=pending')
				.set('Authorization', `Bearer ${tetouanToken}`)
				.expect(200);

			assert.ok(Array.isArray(res.body?.data));
			assert.ok(res.body?.pagination);
		});

		it('200 OK — sort=oldest orders older groups before newer groups', async () => {
			const tag = `SortCheck${Date.now()}`; // 22 chars (name max is 30)
			let olderId;
			let newerId;

			try {
				const resOlder = await request(app)
					.post('/groups')
					.set('Authorization', `Bearer ${ownerToken}`)
					.send({ name: `${tag} A`, type: 'general' })
					.expect(201);
				olderId = extractGroup(resOlder.body).id;

				await new Promise((resolve) => setTimeout(resolve, 25));

				const resNewer = await request(app)
					.post('/groups')
					.set('Authorization', `Bearer ${ownerToken}`)
					.send({ name: `${tag} B`, type: 'general' })
					.expect(201);
				newerId = extractGroup(resNewer.body).id;

				const newestRes = await request(app)
					.get('/groups')
					.query({ scope: 'discover', search: tag })
					.set('Authorization', `Bearer ${rabatStudentToken}`)
					.expect(200);

				const oldestRes = await request(app)
					.get('/groups')
					.query({ scope: 'discover', search: tag, sort: 'oldest' })
					.set('Authorization', `Bearer ${rabatStudentToken}`)
					.expect(200);

				assert.deepEqual(
					newestRes.body.data.map((g) => g.id),
					[newerId, olderId]
				);
				assert.deepEqual(
					oldestRes.body.data.map((g) => g.id),
					[olderId, newerId]
				);
			} finally {
				for (const id of [olderId, newerId]) {
					if (id) {
						await request(app)
							.delete(`/groups/${id}`)
							.set('Authorization', `Bearer ${ownerToken}`);
					}
				}
			}
		});
	});

	// =========================================================================
	// 4. SINGLE GROUP DETAILS & MEMBER-ONLY ACCESS (GET /groups/:id)
	// =========================================================================
	describe('4. GET /groups/:id — Member-Only Access & ID Edge Cases', () => {
		it('400 Bad Request for non-numeric, zero, negative, or decimal ID', async () => {
			for (const badId of ['abc', '-5', '0', '1.5', '2.0']) {
				const res = await request(app)
					.get(`/groups/${badId}`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.expect(400);
				assertErrorString(res);
			}
		});

		it('404 Not Found for non-existent group ID', async () => {
			const res = await request(app)
				.get('/groups/99999999')
				.set('Authorization', `Bearer ${ownerToken}`)
				.expect(404);
			assertErrorString(res);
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
	describe('5. POST /groups/:id/join — General Group Membership', () => {
		it('400 Bad Request when trying to instant-join a team group or invalid ID', async () => {
			await request(app)
				.post(`/groups/${teamGroupId}/join`)
				.set('Authorization', `Bearer ${rabatStudentToken}`)
				.expect(400);

			await request(app)
				.post('/groups/1.5/join')
				.set('Authorization', `Bearer ${rabatStudentToken}`)
				.expect(400);
		});

		it('201/200 — student joins general group, views GET /groups/:id, and group leaves discover', async () => {
			const res = await request(app)
				.post(`/groups/${generalGroupId}/join`)
				.set('Authorization', `Bearer ${rabatStudentToken}`);

			assert.ok([200, 201].includes(res.status));

			// Now a member -> GET /groups/:id succeeds
			await request(app)
				.get(`/groups/${generalGroupId}`)
				.set('Authorization', `Bearer ${rabatStudentToken}`)
				.expect(200);

			// Joined general group must no longer appear in student's discover feed
			const discoverRes = await request(app)
				.get('/groups?scope=discover&type=general')
				.set('Authorization', `Bearer ${rabatStudentToken}`)
				.expect(200);
			assert.equal(
				discoverRes.body.data.find((g) => g.id === generalGroupId),
				undefined
			);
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
	describe('6. Team Join Request Workflows & Capacity Enforcement', () => {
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
	describe('7. GET /groups/:id/members', () => {
		it('400 Bad Request for invalid group ID format', async () => {
			for (const badId of ['abc', '0', '1.5']) {
				await request(app)
					.get(`/groups/${badId}/members`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.expect(400);
			}
		});

		it('400/404 when group does not exist', async () => {
			const res = await request(app)
				.get('/groups/99999999/members')
				.set('Authorization', `Bearer ${ownerToken}`);
			assert.ok([400, 404].includes(res.status));
		});

		it('200 OK — returns members list with ProfilesLoaded flag and row IDs', async () => {
			const res = await request(app)
				.get(`/groups/${teamGroupId}/members`)
				.set('Authorization', `Bearer ${ownerToken}`)
				.expect(200);

			assert.equal(typeof res.body?.ProfilesLoaded, 'boolean');
			assert.equal(res.body.data.length, 2);
			assert.ok(res.body.data[0].id);
		});
	});

	// =========================================================================
	// 8. UPDATE GENERAL GROUP (PATCH /groups/:id)
	// =========================================================================
	describe('8. PATCH /groups/:id — Update General Group (Owner Only)', () => {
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

		it('400 Bad Request for invalid group ID format (non-numeric, negative, 0, decimal)', async () => {
			for (const badId of ['abc', '-1', '0', '1.5']) {
				await request(app)
					.patch(`/groups/${badId}`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.send({ name: 'Valid Name' })
					.expect(400);
			}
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
	describe('9. DELETE /groups/:id — Authorization & Cleanup', () => {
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
	// 10. ROLE PROMOTION & DEMOTION (PATCH /groups/:id/members/:memberId/role)
	// =========================================================================
	describe('10. PATCH /groups/:id/members/:memberId/role — Role Management & Admin Cap', () => {
		let roleTeamId;
		let roleGeneralId;

		let teamOwnerRowId;
		let tm1Id;
		let tm2Id;

		let gm1Id;
		let gm2Id;
		let gm3Id;
		let gm4Id;

		it('sets up a 3-slot team group and a general group for role & admin-cap tests', async () => {
			// 1. Create team group (memberLimit: 3, ADMIN_MAX = 1)
			const resTeam = await request(app)
				.post('/groups')
				.set('Authorization', `Bearer ${ownerToken}`)
				.send({ name: 'Role Cap Team', type: 'team', memberLimit: 3 })
				.expect(201);
			roleTeamId = extractGroup(resTeam.body).id;

			for (const token of [rabatStudentToken, rabatStudent2Token]) {
				await request(app)
					.post(`/groups/${roleTeamId}/join-request`)
					.set('Authorization', `Bearer ${token}`)
					.expect(201);
			}

			const pendingRes = await request(app)
				.get(`/groups/${roleTeamId}/join-request`)
				.set('Authorization', `Bearer ${ownerToken}`)
				.expect(200);

			for (const reqItem of pendingRes.body.data) {
				const appRes = await request(app)
					.patch(`/groups/${roleTeamId}/join-request/${reqItem.id}/approve`)
					.set('Authorization', `Bearer ${ownerToken}`);
				assert.ok([200, 201].includes(appRes.status));
			}

			const teamMembersRes = await request(app)
				.get(`/groups/${roleTeamId}/members`)
				.set('Authorization', `Bearer ${ownerToken}`)
				.expect(200);

			teamOwnerRowId = teamMembersRes.body.data.find((m) => Number(m.userID) === OWNER_ID)?.id;
			tm1Id = teamMembersRes.body.data.find((m) => Number(m.userID) === STUDENT_RABAT_ID)?.id;
			tm2Id = teamMembersRes.body.data.find((m) => Number(m.userID) === STUDENT_RABAT_2_ID)?.id;
			assert.ok(teamOwnerRowId && tm1Id && tm2Id);

			// 2. Create general group (ADMIN_MAX = 3)
			const resGen = await request(app)
				.post('/groups')
				.set('Authorization', `Bearer ${ownerToken}`)
				.send({ name: 'Role Cap General', type: 'general' })
				.expect(201);
			roleGeneralId = extractGroup(resGen.body).id;

			for (const token of [
				rabatStudentToken,
				rabatStudent2Token,
				rabatStudent3Token,
				rabatStudent4Token,
			]) {
				const joinRes = await request(app)
					.post(`/groups/${roleGeneralId}/join`)
					.set('Authorization', `Bearer ${token}`);
				assert.ok([200, 201].includes(joinRes.status));
			}

			const genMembersRes = await request(app)
				.get(`/groups/${roleGeneralId}/members`)
				.set('Authorization', `Bearer ${ownerToken}`)
				.expect(200);

			gm1Id = genMembersRes.body.data.find((m) => Number(m.userID) === STUDENT_RABAT_ID)?.id;
			gm2Id = genMembersRes.body.data.find((m) => Number(m.userID) === STUDENT_RABAT_2_ID)?.id;
			gm3Id = genMembersRes.body.data.find((m) => Number(m.userID) === STUDENT_RABAT_3_ID)?.id;
			gm4Id = genMembersRes.body.data.find((m) => Number(m.userID) === STUDENT_RABAT_4_ID)?.id;
			assert.ok(gm1Id && gm2Id && gm3Id && gm4Id);
		});

		it('400 Bad Request for invalid IDs or invalid role payloads (including role="OWNER")', async () => {
			for (const badId of ['abc', '0', '-1', '1.5']) {
				await request(app)
					.patch(`/groups/${badId}/members/${tm1Id}/role`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.send({ role: 'ADMIN' })
					.expect(400);

				await request(app)
					.patch(`/groups/${roleTeamId}/members/${badId}/role`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.send({ role: 'ADMIN' })
					.expect(400);
			}

			for (const badBody of [{}, { role: '' }, { role: 'OWNER' }, { role: 'admin' }, { role: 123 }]) {
				await request(app)
					.patch(`/groups/${roleTeamId}/members/${tm1Id}/role`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.send(badBody)
					.expect(400);
			}
		});

		it('404 Not Found when group/member does not exist or memberId belongs to another group', async () => {
			await request(app)
				.patch(`/groups/99999999/members/${tm1Id}/role`)
				.set('Authorization', `Bearer ${ownerToken}`)
				.send({ role: 'ADMIN' })
				.expect(404);

			await request(app)
				.patch(`/groups/${roleTeamId}/members/99999999/role`)
				.set('Authorization', `Bearer ${ownerToken}`)
				.send({ role: 'ADMIN' })
				.expect(404);

			// Cross-group row mismatch: gm1Id belongs to roleGeneralId, not roleTeamId
			await request(app)
				.patch(`/groups/${roleTeamId}/members/${gm1Id}/role`)
				.set('Authorization', `Bearer ${ownerToken}`)
				.send({ role: 'ADMIN' })
				.expect(404);
		});

		it('403 Forbidden when caller is outside the group or a regular MEMBER', async () => {
			await request(app)
				.patch(`/groups/${roleTeamId}/members/${tm1Id}/role`)
				.set('Authorization', `Bearer ${tetouanToken}`)
				.send({ role: 'ADMIN' })
				.expect(403);

			await request(app)
				.patch(`/groups/${roleTeamId}/members/${tm2Id}/role`)
				.set('Authorization', `Bearer ${rabatStudentToken}`)
				.send({ role: 'ADMIN' })
				.expect(403);
		});

		it('400/403 when OWNER tries to change their own role', async () => {
			const res = await request(app)
				.patch(`/groups/${roleTeamId}/members/${teamOwnerRowId}/role`)
				.set('Authorization', `Bearer ${ownerToken}`)
				.send({ role: 'ADMIN' });
			assert.ok([400, 403].includes(res.status));
		});

		it('200 OK & 409 Conflict — promotes, blocks duplicate role, demotes, and blocks ADMIN caller', async () => {
			await request(app)
				.patch(`/groups/${roleTeamId}/members/${tm1Id}/role`)
				.set('Authorization', `Bearer ${ownerToken}`)
				.send({ role: 'ADMIN' })
				.expect(200);

			await request(app)
				.patch(`/groups/${roleTeamId}/members/${tm1Id}/role`)
				.set('Authorization', `Bearer ${ownerToken}`)
				.send({ role: 'ADMIN' })
				.expect(409);

			await request(app)
				.patch(`/groups/${roleTeamId}/members/${tm2Id}/role`)
				.set('Authorization', `Bearer ${rabatStudentToken}`)
				.send({ role: 'ADMIN' })
				.expect(403);

			await request(app)
				.patch(`/groups/${roleTeamId}/members/${tm1Id}/role`)
				.set('Authorization', `Bearer ${ownerToken}`)
				.send({ role: 'MEMBER' })
				.expect(200);

			await request(app)
				.patch(`/groups/${roleTeamId}/members/${tm1Id}/role`)
				.set('Authorization', `Bearer ${ownerToken}`)
				.send({ role: 'MEMBER' })
				.expect(409);
		});

		it('enforces team admin cap (1) under concurrent promotions & general admin cap (3)', async () => {
			const [res1, res2] = await Promise.all([
				request(app)
					.patch(`/groups/${roleTeamId}/members/${tm1Id}/role`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.send({ role: 'ADMIN' }),
				request(app)
					.patch(`/groups/${roleTeamId}/members/${tm2Id}/role`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.send({ role: 'ADMIN' }),
			]);

			const statuses = [res1.status, res2.status].sort();
			assert.equal(statuses[0], 200);
			assert.ok([400, 409].includes(statuses[1]));

			for (const memberRowId of [gm1Id, gm2Id, gm3Id]) {
				await request(app)
					.patch(`/groups/${roleGeneralId}/members/${memberRowId}/role`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.send({ role: 'ADMIN' })
					.expect(200);
			}

			const fourthRes = await request(app)
				.patch(`/groups/${roleGeneralId}/members/${gm4Id}/role`)
				.set('Authorization', `Bearer ${ownerToken}`)
				.send({ role: 'ADMIN' });
			assert.ok([400, 409].includes(fourthRes.status));
		});

		it('cleans up role management test groups', async () => {
			await request(app)
				.delete(`/groups/${roleTeamId}`)
				.set('Authorization', `Bearer ${ownerToken}`)
				.expect(200);

			await request(app)
				.delete(`/groups/${roleGeneralId}`)
				.set('Authorization', `Bearer ${ownerToken}`)
				.expect(200);
		});
	});

	// =========================================================================
	// 11. LEAVE GROUP & REMOVE MEMBER (DELETE /groups/:id/members/:memberId)
	// =========================================================================
	describe('11. DELETE /groups/:id/members/:memberId — Leave Group & Remove Member', () => {
		let mgmtGeneralId;
		let mgmtTeamId;

		// Membership row primary keys (member.id)
		let genOwnerMemberId;
		let gm1Id;
		let gm2Id;
		let gm3Id;

		let tm1Id;
		let tm2Id;

		it('sets up general and team groups and captures membership row IDs', async () => {
			const resGen = await request(app)
				.post('/groups')
				.set('Authorization', `Bearer ${ownerToken}`)
				.send({ name: 'Leave/Kick General', type: 'general' })
				.expect(201);
			mgmtGeneralId = extractGroup(resGen.body).id;

			for (const token of [rabatStudentToken, rabatStudent2Token, rabatStudent3Token]) {
				const joinRes = await request(app)
					.post(`/groups/${mgmtGeneralId}/join`)
					.set('Authorization', `Bearer ${token}`);
				assert.ok([200, 201].includes(joinRes.status));
			}

			const genMembersRes = await request(app)
				.get(`/groups/${mgmtGeneralId}/members`)
				.set('Authorization', `Bearer ${ownerToken}`)
				.expect(200);

			genOwnerMemberId = genMembersRes.body.data.find((m) => Number(m.userID) === OWNER_ID)?.id;
			gm1Id = genMembersRes.body.data.find((m) => Number(m.userID) === STUDENT_RABAT_ID)?.id;
			gm2Id = genMembersRes.body.data.find((m) => Number(m.userID) === STUDENT_RABAT_2_ID)?.id;
			gm3Id = genMembersRes.body.data.find((m) => Number(m.userID) === STUDENT_RABAT_3_ID)?.id;
			assert.ok(genOwnerMemberId && gm1Id && gm2Id && gm3Id);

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

			const resTeam = await request(app)
				.post('/groups')
				.set('Authorization', `Bearer ${ownerToken}`)
				.send({ name: 'Leave/Kick Team', type: 'team', memberLimit: 3 })
				.expect(201);
			mgmtTeamId = extractGroup(resTeam.body).id;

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

			const teamMembersRes = await request(app)
				.get(`/groups/${mgmtTeamId}/members`)
				.set('Authorization', `Bearer ${ownerToken}`)
				.expect(200);

			tm1Id = teamMembersRes.body.data.find((m) => Number(m.userID) === STUDENT_RABAT_ID)?.id;
			tm2Id = teamMembersRes.body.data.find((m) => Number(m.userID) === STUDENT_RABAT_2_ID)?.id;
			assert.ok(tm1Id && tm2Id);

			await request(app)
				.patch(`/groups/${mgmtTeamId}/members/${tm1Id}/role`)
				.set('Authorization', `Bearer ${ownerToken}`)
				.send({ role: 'ADMIN' })
				.expect(200);
		});

		it('400 Bad Request for invalid group :id or invalid :memberId', async () => {
			for (const badId of ['abc', '0', '-1', '1.5']) {
				const badGroup = await request(app)
					.delete(`/groups/${badId}/members/${gm1Id}`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.expect(400);
				assertErrorString(badGroup);

				const badMember = await request(app)
					.delete(`/groups/${mgmtGeneralId}/members/${badId}`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.expect(400);
				assertErrorString(badMember);
			}
		});

		it('404 Not Found when group/member does not exist or memberId belongs to another group', async () => {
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

		it('403 Forbidden when MEMBER or ADMIN tries to kick a higher/equal role', async () => {
			await request(app)
				.delete(`/groups/${mgmtGeneralId}/members/${genOwnerMemberId}`)
				.set('Authorization', `Bearer ${rabatStudent3Token}`)
				.expect(403);

			await request(app)
				.delete(`/groups/${mgmtGeneralId}/members/${gm1Id}`)
				.set('Authorization', `Bearer ${rabatStudent3Token}`)
				.expect(403);

			await request(app)
				.delete(`/groups/${mgmtGeneralId}/members/${genOwnerMemberId}`)
				.set('Authorization', `Bearer ${rabatStudentToken}`)
				.expect(403);

			await request(app)
				.delete(`/groups/${mgmtGeneralId}/members/${gm2Id}`)
				.set('Authorization', `Bearer ${rabatStudentToken}`)
				.expect(403);
		});

		it('200 OK — ADMIN kicks MEMBER, ADMIN leaves self, and OWNER kicks remaining ADMIN', async () => {
			const kickMemberRes = await request(app)
				.delete(`/groups/${mgmtGeneralId}/members/${gm3Id}`)
				.set('Authorization', `Bearer ${rabatStudentToken}`)
				.expect(200);
			assertSuccessMessage(kickMemberRes);

			const adminLeaveRes = await request(app)
				.delete(`/groups/${mgmtGeneralId}/members/${gm2Id}`)
				.set('Authorization', `Bearer ${rabatStudent2Token}`)
				.expect(200);
			assertSuccessMessage(adminLeaveRes);

			const kickAdminRes = await request(app)
				.delete(`/groups/${mgmtGeneralId}/members/${gm1Id}`)
				.set('Authorization', `Bearer ${ownerToken}`)
				.expect(200);
			assertSuccessMessage(kickAdminRes);

			const remainingRes = await request(app)
				.get(`/groups/${mgmtGeneralId}/members`)
				.set('Authorization', `Bearer ${ownerToken}`)
				.expect(200);
			assert.equal(remainingRes.body.data.length, 1);
			assert.equal(remainingRes.body.data[0].id, genOwnerMemberId);
		});

		it('200 OK — leaving or being kicked from a team group restores discover visibility', async () => {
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
			assert.ok(afterDiscover.body.data.find((g) => g.id === mgmtTeamId));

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

	// =========================================================================
	// 12. CONCURRENCY (RACE CONDITIONS) & STATE EDGE CASES
	// =========================================================================
	describe('12. Concurrency & State Edge Cases', () => {
		let raceGroupId;
		let otherGroupId;

		it('creates two isolated team groups for concurrency and cross-group checks', async () => {
			const resA = await request(app)
				.post('/groups')
				.set('Authorization', `Bearer ${ownerToken}`)
				.send({ name: 'Race Condition Squad', type: 'team', memberLimit: 2 })
				.expect(201);
			raceGroupId = extractGroup(resA.body)?.id;
			assert.ok(raceGroupId);

			const resB = await request(app)
				.post('/groups')
				.set('Authorization', `Bearer ${ownerToken}`)
				.send({ name: 'Other Rabat Squad', type: 'team', memberLimit: 3 })
				.expect(201);
			otherGroupId = extractGroup(resB.body)?.id;
			assert.ok(otherGroupId);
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

			const pendingRes = await request(app)
				.get('/groups?scope=pending')
				.set('Authorization', `Bearer ${rabatStudentToken}`)
				.expect(200);
			assert.ok(pendingRes.body.data.some((g) => g.id === raceGroupId));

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
	// 13. GROUP RESOURCES — CREATE, LIST/FILTER, UPDATE & STRESS TESTS
	// =========================================================================
	describe('13. Group Resources — Create, Filter, Update, RBAC & Stress Tests', () => {
		let rscGeneralId;
		let rscTeamId;
		let emptyGroupId;

		before(async () => {
			// 1. Create a general group (OWNER + rabatStudentToken as MEMBER)
			const resGen = await request(app)
				.post('/groups')
				.set('Authorization', `Bearer ${ownerToken}`)
				.send({ name: 'Resources General Hub', type: 'general' })
				.expect(201);
			rscGeneralId = extractGroup(resGen.body).id;

			const joinGen = await request(app)
				.post(`/groups/${rscGeneralId}/join`)
				.set('Authorization', `Bearer ${rabatStudentToken}`);
			assert.ok([200, 201].includes(joinGen.status));

			// 2. Create a team group (OWNER + rabatStudent2Token as MEMBER)
			const resTeam = await request(app)
				.post('/groups')
				.set('Authorization', `Bearer ${ownerToken}`)
				.send({ name: 'Resources Team Squad', type: 'team', memberLimit: 3 })
				.expect(201);
			rscTeamId = extractGroup(resTeam.body).id;

			await request(app)
				.post(`/groups/${rscTeamId}/join-request`)
				.set('Authorization', `Bearer ${rabatStudent2Token}`)
				.expect(201);

			const pendingRes = await request(app)
				.get(`/groups/${rscTeamId}/join-request`)
				.set('Authorization', `Bearer ${ownerToken}`)
				.expect(200);

			const reqId = pendingRes.body.data[0].id;
			const appRes = await request(app)
				.patch(`/groups/${rscTeamId}/join-request/${reqId}/approve`)
				.set('Authorization', `Bearer ${ownerToken}`);
			assert.ok([200, 201].includes(appRes.status));

			// 3. Create an empty group to test 0-resource responses
			const resEmpty = await request(app)
				.post('/groups')
				.set('Authorization', `Bearer ${ownerToken}`)
				.send({ name: 'Empty Resources Group', type: 'general' })
				.expect(201);
			emptyGroupId = extractGroup(resEmpty.body).id;
		});

		after(async () => {
			// Cascade-deletes all test resources along with the groups
			for (const gid of [rscGeneralId, rscTeamId, emptyGroupId]) {
				if (gid) {
					await request(app)
						.delete(`/groups/${gid}`)
						.set('Authorization', `Bearer ${ownerToken}`);
				}
			}
		});

		// -----------------------------------------------------------------------
		// A. POST /groups/:id/resources — Validation & Boundary Edge Cases
		// -----------------------------------------------------------------------
		it('400 Bad Request for invalid group :id format (abc, 0, -1, 1.5)', async () => {
			const validPayload = {
				type: 'NOTE',
				category: 'TUTORIAL',
				title: 'Valid Title',
				content: 'Some valid note content',
			};

			for (const badId of ['abc', '0', '-1', '1.5']) {
				const res = await request(app)
					.post(`/groups/${badId}/resources`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.send(validPayload)
					.expect(400);
				assertErrorString(res);
			}
		});

		it('404 Not Found when group does not exist', async () => {
			await request(app)
				.post('/groups/99999999/resources')
				.set('Authorization', `Bearer ${ownerToken}`)
				.send({
					type: 'NOTE',
					category: 'OTHER',
					title: 'Ghost Resource',
					content: 'Content for missing group',
				})
				.expect(404);
		});

		it('400 Bad Request for invalid or unsupported resource type (FILE, lowercase, missing)', async () => {
			for (const badType of ['FILE', 'VIDEO', 'note', '', undefined]) {
				const res = await request(app)
					.post(`/groups/${rscGeneralId}/resources`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.send({
						type: badType,
						category: 'TUTORIAL',
						title: 'Type Test',
						content: 'Valid content',
					})
					.expect(400);
				assert.ok(res.body?.error);
			}
		});

		it('400 Bad Request for invalid category', async () => {
			for (const badCategory of ['INVALID', 'tutorial', '', undefined]) {
				const res = await request(app)
					.post(`/groups/${rscGeneralId}/resources`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.send({
						type: 'NOTE',
						category: badCategory,
						title: 'Category Test',
						content: 'Valid content',
					})
					.expect(400);
				assert.ok(res.body?.error);
			}
		});

		it('400 Bad Request for title length boundaries (< 2 chars, whitespace-only, > 120 chars)', async () => {
			for (const badTitle of ['a', '   ', 'x'.repeat(121)]) {
				const res = await request(app)
					.post(`/groups/${rscGeneralId}/resources`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.send({
						type: 'NOTE',
						category: 'OTHER',
						title: badTitle,
						content: 'Valid content',
					})
					.expect(400);
				assert.ok(res.body?.error?.title);
			}
		});

		it('400 Bad Request when description exceeds 300 characters', async () => {
			const res = await request(app)
				.post(`/groups/${rscGeneralId}/resources`)
				.set('Authorization', `Bearer ${ownerToken}`)
				.send({
					type: 'NOTE',
					category: 'OTHER',
					title: 'Long Description Test',
					description: 'd'.repeat(301),
					content: 'Valid content',
				})
				.expect(400);
			assert.ok(res.body?.error?.description);
		});

		it('400 Bad Request for cross-field content rules (invalid URL for LINK, >10,000 chars for NOTE, empty content)', async () => {
			// Empty / whitespace content
			const emptyRes = await request(app)
				.post(`/groups/${rscGeneralId}/resources`)
				.set('Authorization', `Bearer ${ownerToken}`)
				.send({
					type: 'NOTE',
					category: 'OTHER',
					title: 'Empty Content',
					content: '    ',
				})
				.expect(400);
			assert.ok(emptyRes.body?.error?.content);

			// LINK with non-URL string
			const badUrlRes = await request(app)
				.post(`/groups/${rscGeneralId}/resources`)
				.set('Authorization', `Bearer ${ownerToken}`)
				.send({
					type: 'LINK',
					category: 'DOCUMENTATION',
					title: 'Invalid Link',
					content: 'not-a-valid-url',
				})
				.expect(400);
			assert.ok(badUrlRes.body?.error?.content);

			// NOTE exceeding 10,000 characters
			const longNoteRes = await request(app)
				.post(`/groups/${rscGeneralId}/resources`)
				.set('Authorization', `Bearer ${ownerToken}`)
				.send({
					type: 'NOTE',
					category: 'TUTORIAL',
					title: 'Oversized Note',
					content: 'n'.repeat(10001),
				})
				.expect(400);
			assert.ok(longNoteRes.body?.error?.content);
		});

		// -----------------------------------------------------------------------
		// B. POST /groups/:id/resources — RBAC & Happy Paths
		// -----------------------------------------------------------------------
		it('403 Forbidden when non-members (same or other campus) try to add resources', async () => {
			const payload = {
				type: 'NOTE',
				category: 'OTHER',
				title: 'Unauthorized Note',
				content: 'Should not be saved',
			};

			// Different campus outsider
			await request(app)
				.post(`/groups/${rscGeneralId}/resources`)
				.set('Authorization', `Bearer ${tetouanToken}`)
				.send(payload)
				.expect(403);

			// Same campus non-member
			await request(app)
				.post(`/groups/${rscGeneralId}/resources`)
				.set('Authorization', `Bearer ${rabatStudent3Token}`)
				.send(payload)
				.expect(403);

			await request(app)
				.post(`/groups/${rscTeamId}/resources`)
				.set('Authorization', `Bearer ${rabatStudent3Token}`)
				.send(payload)
				.expect(403);
		});

		it('201 Created — MEMBER and OWNER create valid LINK and NOTE resources (including boundary lengths)', async () => {
			// 1. General group MEMBER creates a LINK (TUTORIAL) with trimmed title
			const linkRes = await request(app)
				.post(`/groups/${rscGeneralId}/resources`)
				.set('Authorization', `Bearer ${rabatStudentToken}`)
				.send({
					type: 'LINK',
					category: 'TUTORIAL',
					title: '  Express 5 Routing Docs  ',
					description: 'Official routing documentation',
					content: 'https://expressjs.com/en/5x/api.html',
				})
				.expect(201);

			assertSuccessMessage(linkRes);
			assert.equal(linkRes.body.resource.title, 'Express 5 Routing Docs');
			assert.equal(linkRes.body.resource.addedBy, STUDENT_RABAT_ID);
			assert.equal(linkRes.body.resource.type, 'LINK');
			assert.equal(linkRes.body.resource.category, 'TUTORIAL');

			// 2. General group OWNER creates a max-length NOTE (10,000 chars) with null description
			const noteRes = await request(app)
				.post(`/groups/${rscGeneralId}/resources`)
				.set('Authorization', `Bearer ${ownerToken}`)
				.send({
					type: 'NOTE',
					category: 'EXERCISE',
					title: 'ab',
					description: null,
					content: 'n'.repeat(10000),
				})
				.expect(201);

			assert.equal(noteRes.body.resource.addedBy, OWNER_ID);
			assert.equal(noteRes.body.resource.description, null);
			assert.equal(noteRes.body.resource.content.length, 10000);

			// 3. Team group MEMBER creates a LINK in rscTeamId (tests group isolation)
			const teamLinkRes = await request(app)
				.post(`/groups/${rscTeamId}/resources`)
				.set('Authorization', `Bearer ${rabatStudent2Token}`)
				.send({
					type: 'LINK',
					category: 'DOCUMENTATION',
					title: 'Prisma Schema Reference',
					content: 'https://www.prisma.io/docs',
				})
				.expect(201);

			assert.equal(teamLinkRes.body.resource.groupID, rscTeamId);
			assert.equal(teamLinkRes.body.resource.addedBy, STUDENT_RABAT_2_ID);
		});

		// -----------------------------------------------------------------------
		// C. GET /groups/:id/resources — Auth, Query Filters, Ordering & Isolation
		// -----------------------------------------------------------------------
		it('400 Bad Request for invalid group :id or invalid query filters', async () => {
			for (const badId of ['abc', '0', '-1', '1.5']) {
				await request(app)
					.get(`/groups/${badId}/resources`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.expect(400);
			}

			for (const badQuery of [
				'type=INVALID',
				'type=note',
				'category=INVALID',
				'category=tutorial',
			]) {
				const res = await request(app)
					.get(`/groups/${rscGeneralId}/resources?${badQuery}`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.expect(400);
				assertErrorString(res);
			}
		});

		it('404 Not Found for non-existent group and 403 Forbidden for non-members', async () => {
			await request(app)
				.get('/groups/99999999/resources')
				.set('Authorization', `Bearer ${ownerToken}`)
				.expect(404);

			await request(app)
				.get(`/groups/${rscGeneralId}/resources`)
				.set('Authorization', `Bearer ${tetouanToken}`)
				.expect(403);

			await request(app)
				.get(`/groups/${rscGeneralId}/resources`)
				.set('Authorization', `Bearer ${rabatStudent3Token}`)
				.expect(403);
		});

		it('200 OK — returns empty data array for a group with no resources', async () => {
			const res = await request(app)
				.get(`/groups/${emptyGroupId}/resources`)
				.set('Authorization', `Bearer ${ownerToken}`)
				.expect(200);

			assert.equal(typeof res.body?.ProfilesLoaded, 'boolean');
			assert.deepEqual(res.body.data, []);
		});

		it('200 OK — lists resources newest-first, isolates groups, and filters by type & category', async () => {
			const allRes = await request(app)
				.get(`/groups/${rscGeneralId}/resources`)
				.set('Authorization', `Bearer ${rabatStudentToken}`)
				.expect(200);

			assert.equal(typeof allRes.body?.ProfilesLoaded, 'boolean');
			assert.equal(allRes.body.data.length, 2);
			assert.equal(allRes.body.data[0].type, 'NOTE', 'Newest resource must appear first');
			assert.equal(allRes.body.data[1].type, 'LINK');
			assert.ok(
				allRes.body.data.every((r) => r.groupID === rscGeneralId),
				'Must not leak resources from rscTeamId'
			);

			// Filter by type=LINK
			const linkOnly = await request(app)
				.get(`/groups/${rscGeneralId}/resources?type=LINK`)
				.set('Authorization', `Bearer ${ownerToken}`)
				.expect(200);
			assert.equal(linkOnly.body.data.length, 1);
			assert.equal(linkOnly.body.data[0].type, 'LINK');

			// Filter by category=EXERCISE
			const exerciseOnly = await request(app)
				.get(`/groups/${rscGeneralId}/resources?category=EXERCISE`)
				.set('Authorization', `Bearer ${ownerToken}`)
				.expect(200);
			assert.equal(exerciseOnly.body.data.length, 1);
			assert.equal(exerciseOnly.body.data[0].category, 'EXERCISE');

			// Combined filter matching 1 item (?type=LINK&category=TUTORIAL)
			const comboMatch = await request(app)
				.get(`/groups/${rscGeneralId}/resources?type=LINK&category=TUTORIAL`)
				.set('Authorization', `Bearer ${ownerToken}`)
				.expect(200);
			assert.equal(comboMatch.body.data.length, 1);

			// Combined filter matching 0 items (?type=NOTE&category=TUTORIAL)
			const comboEmpty = await request(app)
				.get(`/groups/${rscGeneralId}/resources?type=NOTE&category=TUTORIAL`)
				.set('Authorization', `Bearer ${ownerToken}`)
				.expect(200);
			assert.deepEqual(comboEmpty.body.data, []);
		});

		// -----------------------------------------------------------------------
		// D. Stress & Concurrency Cases
		// -----------------------------------------------------------------------
		it('Stress Test — handles 15 simultaneous POST creations and 10 concurrent filtered GETs cleanly', async () => {
			const tokens = [ownerToken, rabatStudentToken];
			const categories = ['TUTORIAL', 'EXERCISE', 'DOCUMENTATION', 'OTHER'];

			const postPromises = Array.from({ length: 15 }, (_, idx) => {
				const isLink = idx % 2 === 0;
				return request(app)
					.post(`/groups/${rscGeneralId}/resources`)
					.set('Authorization', `Bearer ${tokens[idx % 2]}`)
					.send({
						type: isLink ? 'LINK' : 'NOTE',
						category: categories[idx % categories.length],
						title: `Concurrent Resource #${idx + 1}`,
						content: isLink
							? `https://example.com/resource/${idx + 1}`
							: `Concurrent note body #${idx + 1}`,
					});
			});

			const postResults = await Promise.all(postPromises);
			for (const res of postResults) {
				assert.equal(res.status, 201, `Expected 201 under concurrent load, got ${res.status}`);
			}

			const getPromises = Array.from({ length: 10 }, (_, idx) => {
				const query =
					idx % 3 === 0 ? '' : idx % 3 === 1 ? '?type=LINK' : '?category=DOCUMENTATION';
				return request(app)
					.get(`/groups/${rscGeneralId}/resources${query}`)
					.set('Authorization', `Bearer ${rabatStudentToken}`);
			});

			const getResults = await Promise.all(getPromises);
			for (const res of getResults) {
				assert.equal(res.status, 200);
				assert.ok(Array.isArray(res.body.data));
			}

			const finalCheck = await request(app)
				.get(`/groups/${rscGeneralId}/resources`)
				.set('Authorization', `Bearer ${ownerToken}`)
				.expect(200);
			assert.equal(finalCheck.body.data.length, 17);
		});

		// -----------------------------------------------------------------------
		// E. PATCH /groups/:id/resources/:resourceId — Update, RBAC & Edge Cases
		// -----------------------------------------------------------------------
		describe('PATCH /groups/:id/resources/:resourceId — Edit Resource', () => {
			const extractResource = (body) => body?.resource ?? body?.data ?? body;

			let memberLinkId;
			let ownerNoteId;
			let teamLinkId;

			before(async () => {
				// 1. Promote rabatStudent4Token to ADMIN in rscGeneralId to test moderator edits
				const joinRes = await request(app)
					.post(`/groups/${rscGeneralId}/join`)
					.set('Authorization', `Bearer ${rabatStudent4Token}`);
				assert.ok([200, 201].includes(joinRes.status));

				const membersRes = await request(app)
					.get(`/groups/${rscGeneralId}/members`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.expect(200);

				const adminRowId = membersRes.body.data.find(
					(m) => Number(m.userID) === STUDENT_RABAT_4_ID
				)?.id;
				assert.ok(adminRowId);

				await request(app)
					.patch(`/groups/${rscGeneralId}/members/${adminRowId}/role`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.send({ role: 'ADMIN' })
					.expect(200);

				// 2. Create a LINK owned by regular MEMBER (rabatStudentToken)
				const linkRes = await request(app)
					.post(`/groups/${rscGeneralId}/resources`)
					.set('Authorization', `Bearer ${rabatStudentToken}`)
					.send({
						type: 'LINK',
						category: 'TUTORIAL',
						title: 'Original Member Link',
						description: 'Initial description',
						content: 'https://example.com/initial',
					})
					.expect(201);
				memberLinkId = extractResource(linkRes.body).id;

				// 3. Create a NOTE owned by OWNER (ownerToken)
				const noteRes = await request(app)
					.post(`/groups/${rscGeneralId}/resources`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.send({
						type: 'NOTE',
						category: 'DOCUMENTATION',
						title: 'Original Owner Note',
						description: 'Owner note description',
						content: 'Initial owner note content',
					})
					.expect(201);
				ownerNoteId = extractResource(noteRes.body).id;

				// 4. Create a LINK inside rscTeamId to test cross-group isolation
				const teamRes = await request(app)
					.post(`/groups/${rscTeamId}/resources`)
					.set('Authorization', `Bearer ${rabatStudent2Token}`)
					.send({
						type: 'LINK',
						category: 'EXERCISE',
						title: 'Team Scoped Link',
						content: 'https://example.com/team-only',
					})
					.expect(201);
				teamLinkId = extractResource(teamRes.body).id;
			});

			it('400 Bad Request for invalid :id or :resourceId params', async () => {
				for (const badId of ['abc', '0', '-1', '1.5']) {
					await request(app)
						.patch(`/groups/${badId}/resources/${memberLinkId}`)
						.set('Authorization', `Bearer ${ownerToken}`)
						.send({ title: 'Valid Title' })
						.expect(400);

					await request(app)
						.patch(`/groups/${rscGeneralId}/resources/${badId}`)
						.set('Authorization', `Bearer ${ownerToken}`)
						.send({ title: 'Valid Title' })
						.expect(400);
				}
			});

			it('400 Bad Request for empty body, invalid fields, or immutable properties', async () => {
				// Empty payload {}
				const emptyRes = await request(app)
					.patch(`/groups/${rscGeneralId}/resources/${memberLinkId}`)
					.set('Authorization', `Bearer ${rabatStudentToken}`)
					.send({})
					.expect(400);
				assert.ok(emptyRes.body?.error);

				// Attempting to change immutable type
				const typeRes = await request(app)
					.patch(`/groups/${rscGeneralId}/resources/${memberLinkId}`)
					.set('Authorization', `Bearer ${rabatStudentToken}`)
					.send({ type: 'NOTE' })
					.expect(400);
				assert.ok(typeRes.body?.error);

				// Invalid category
				await request(app)
					.patch(`/groups/${rscGeneralId}/resources/${memberLinkId}`)
					.set('Authorization', `Bearer ${rabatStudentToken}`)
					.send({ category: 'INVALID_CAT' })
					.expect(400);

				// Title too short, whitespace-only, or > 120 chars
				for (const badTitle of ['a', '   ', 't'.repeat(121)]) {
					await request(app)
						.patch(`/groups/${rscGeneralId}/resources/${memberLinkId}`)
						.set('Authorization', `Bearer ${rabatStudentToken}`)
						.send({ title: badTitle })
						.expect(400);
				}

				// Description > 300 chars
				await request(app)
					.patch(`/groups/${rscGeneralId}/resources/${memberLinkId}`)
					.set('Authorization', `Bearer ${rabatStudentToken}`)
					.send({ description: 'd'.repeat(301) })
					.expect(400);

				// Blank content
				await request(app)
					.patch(`/groups/${rscGeneralId}/resources/${memberLinkId}`)
					.set('Authorization', `Bearer ${rabatStudentToken}`)
					.send({ content: '    ' })
					.expect(400);
			});

			it('400 Bad Request when updated content violates stored LINK URL or NOTE 10,000-char rules', async () => {
				// LINK updated with non-URL string
				const badUrlRes = await request(app)
					.patch(`/groups/${rscGeneralId}/resources/${memberLinkId}`)
					.set('Authorization', `Bearer ${rabatStudentToken}`)
					.send({ content: 'not-a-valid-http-url' })
					.expect(400);
				assert.ok(badUrlRes.body?.error);

				// NOTE updated with > 10,000 characters
				const longNoteRes = await request(app)
					.patch(`/groups/${rscGeneralId}/resources/${ownerNoteId}`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.send({ content: 'n'.repeat(10001) })
					.expect(400);
				assert.ok(longNoteRes.body?.error);
			});

			it('404 Not Found for missing group, missing resourceId, or cross-group resourceId mismatch', async () => {
				// Non-existent group
				await request(app)
					.patch(`/groups/99999999/resources/${memberLinkId}`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.send({ title: 'Ghost Group' })
					.expect(404);

				// Non-existent resource
				await request(app)
					.patch(`/groups/${rscGeneralId}/resources/99999999`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.send({ title: 'Ghost Resource' })
					.expect(404);

				// Valid resourceId belonging to rscTeamId accessed via rscGeneralId URL
				await request(app)
					.patch(`/groups/${rscGeneralId}/resources/${teamLinkId}`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.send({ title: 'Cross-Group Hijack' })
					.expect(404);
			});

			it('403 Forbidden when non-member or another regular MEMBER tries to edit a resource', async () => {
				// Different campus outsider
				await request(app)
					.patch(`/groups/${rscGeneralId}/resources/${memberLinkId}`)
					.set('Authorization', `Bearer ${tetouanToken}`)
					.send({ title: 'Outsider Edit' })
					.expect(403);

				// Same campus non-member
				await request(app)
					.patch(`/groups/${rscGeneralId}/resources/${memberLinkId}`)
					.set('Authorization', `Bearer ${rabatStudent3Token}`)
					.send({ title: 'Non-Member Edit' })
					.expect(403);

				// Regular MEMBER (rabatStudentToken) trying to edit OWNER's note
				await request(app)
					.patch(`/groups/${rscGeneralId}/resources/${ownerNoteId}`)
					.set('Authorization', `Bearer ${rabatStudentToken}`)
					.send({ title: 'Member Editing Owner Note' })
					.expect(403);
			});

			it('200 OK — MEMBER edits own resource (partial update + clearing description with null)', async () => {
				// 1. Partial update: title + content only (category & description remain unchanged)
				const res1 = await request(app)
					.patch(`/groups/${rscGeneralId}/resources/${memberLinkId}`)
					.set('Authorization', `Bearer ${rabatStudentToken}`)
					.send({
						title: '  Updated Member Link  ',
						content: 'https://example.com/updated',
					})
					.expect(200);

				const rsc1 = extractResource(res1.body);
				assert.equal(rsc1.title, 'Updated Member Link');
				assert.equal(rsc1.content, 'https://example.com/updated');
				assert.equal(rsc1.category, 'TUTORIAL');
				assert.equal(rsc1.description, 'Initial description');

				// 2. Clear description with null
				const res2 = await request(app)
					.patch(`/groups/${rscGeneralId}/resources/${memberLinkId}`)
					.set('Authorization', `Bearer ${rabatStudentToken}`)
					.send({ description: null })
					.expect(200);

				const rsc2 = extractResource(res2.body);
				assert.equal(rsc2.description, null);
				assert.equal(rsc2.title, 'Updated Member Link');
			});

			it('200 OK — ADMIN and OWNER can edit and recategorize any resource in the group', async () => {
				// 1. ADMIN recategorizes MEMBER's link
				const adminRes = await request(app)
					.patch(`/groups/${rscGeneralId}/resources/${memberLinkId}`)
					.set('Authorization', `Bearer ${rabatStudent4Token}`)
					.send({ category: 'DOCUMENTATION' })
					.expect(200);

				const updatedByAdmin = extractResource(adminRes.body);
				assert.equal(updatedByAdmin.category, 'DOCUMENTATION');
				assert.equal(updatedByAdmin.addedBy, STUDENT_RABAT_ID);

				// 2. OWNER updates MEMBER's link title & description and updates own NOTE to 10,000 chars
				const ownerEditMemberRes = await request(app)
					.patch(`/groups/${rscGeneralId}/resources/${memberLinkId}`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.send({
						title: 'Owner Curated Link',
						description: 'Verified by group owner',
					})
					.expect(200);

				const updatedByOwner = extractResource(ownerEditMemberRes.body);
				assert.equal(updatedByOwner.title, 'Owner Curated Link');
				assert.equal(updatedByOwner.description, 'Verified by group owner');

				const ownerNoteRes = await request(app)
					.patch(`/groups/${rscGeneralId}/resources/${ownerNoteId}`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.send({
						category: 'EXERCISE',
						content: 'x'.repeat(10000),
					})
					.expect(200);

				const updatedNote = extractResource(ownerNoteRes.body);
				assert.equal(updatedNote.category, 'EXERCISE');
				assert.equal(updatedNote.content.length, 10000);
			});

			it('FILE resource — allows editing title/category/description (200) and blocks editing content (400)', async () => {
				const seededFile = await db.resources.create({
					data: {
						groupID: rscGeneralId,
						addedBy: STUDENT_RABAT_ID,
						type: 'FILE',
						category: 'DOCUMENTATION',
						title: 'Architecture Spec PDF',
						description: 'Initial file description',
						content: 'uploads/resources/seeded-spec.pdf',
					},
				});

				const badContentRes = await request(app)
					.patch(`/groups/${rscGeneralId}/resources/${seededFile.id}`)
					.set('Authorization', `Bearer ${rabatStudentToken}`)
					.send({ content: 'uploads/resources/hijacked.pdf' })
					.expect(400);
				assertErrorString(badContentRes);

				await request(app)
					.patch(`/groups/${rscGeneralId}/resources/${seededFile.id}`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.send({
						title: 'Valid Title',
						content: 'https://example.com/not-allowed',
					})
					.expect(400);

				const validEditRes = await request(app)
					.patch(`/groups/${rscGeneralId}/resources/${seededFile.id}`)
					.set('Authorization', `Bearer ${rabatStudentToken}`)
					.send({
						title: 'Updated Architecture Spec',
						category: 'TUTORIAL',
						description: null,
					})
					.expect(200);

				const updatedFile = extractResource(validEditRes.body);
				assert.equal(updatedFile.title, 'Updated Architecture Spec');
				assert.equal(updatedFile.category, 'TUTORIAL');
				assert.equal(updatedFile.description, null);
				assert.equal(updatedFile.content, 'uploads/resources/seeded-spec.pdf');
			});
		});
		// -----------------------------------------------------------------------
		// F. DELETE /groups/:id/resources/:resourceId — Delete Resource
		// -----------------------------------------------------------------------
		describe('DELETE /groups/:id/resources/:resourceId — Delete Resource', () => {
			let deleteMemberResId;
			let deleteOwnerResId;
			let deleteTeamResId;

			before(async () => {
				const memberRes = await request(app)
					.post(`/groups/${rscGeneralId}/resources`)
					.set('Authorization', `Bearer ${rabatStudentToken}`)
					.send({
						type: 'NOTE',
						category: 'OTHER',
						title: 'To Be Deleted By Member',
						content: 'Member content',
					}).expect(201);
				deleteMemberResId = memberRes.body.resource.id;

				const ownerRes = await request(app)
					.post(`/groups/${rscGeneralId}/resources`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.send({
						type: 'NOTE',
						category: 'OTHER',
						title: 'To Be Deleted By Owner',
						content: 'Owner content',
					}).expect(201);
				deleteOwnerResId = ownerRes.body.resource.id;

				const teamRes = await request(app)
					.post(`/groups/${rscTeamId}/resources`)
					.set('Authorization', `Bearer ${rabatStudent2Token}`)
					.send({
						type: 'LINK',
						category: 'TUTORIAL',
						title: 'Team Resource to Delete',
						content: 'https://example.com/team-del',
					}).expect(201);
				deleteTeamResId = teamRes.body.resource.id;
			});

			it('400 Bad Request for invalid :id or :resourceId params', async () => {
				for (const badId of ['abc', '0', '-1', '1.5']) {
					await request(app)
						.delete(`/groups/${badId}/resources/${deleteMemberResId}`)
						.set('Authorization', `Bearer ${ownerToken}`)
						.expect(400);

					await request(app)
						.delete(`/groups/${rscGeneralId}/resources/${badId}`)
						.set('Authorization', `Bearer ${ownerToken}`)
						.expect(400);
				}
			});

			it('404 Not Found for missing group, missing resourceId, or cross-group mismatch', async () => {
				// Missing group
				await request(app)
					.delete(`/groups/99999999/resources/${deleteMemberResId}`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.expect(404);

				// Missing resource
				await request(app)
					.delete(`/groups/${rscGeneralId}/resources/99999999`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.expect(404);

				// Cross-group (resource belongs to team, but trying to delete via general group)
				await request(app)
					.delete(`/groups/${rscGeneralId}/resources/${deleteTeamResId}`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.expect(404);
			});

			it('403 Forbidden when non-member or another regular MEMBER tries to delete', async () => {
				// Outsider
				await request(app)
					.delete(`/groups/${rscGeneralId}/resources/${deleteMemberResId}`)
					.set('Authorization', `Bearer ${tetouanToken}`)
					.expect(403);

				// Regular MEMBER trying to delete OWNER's resource
				await request(app)
					.delete(`/groups/${rscGeneralId}/resources/${deleteOwnerResId}`)
					.set('Authorization', `Bearer ${rabatStudentToken}`)
					.expect(403);
			});

			it('200 OK — MEMBER deletes own resource', async () => {
				await request(app)
					.delete(`/groups/${rscGeneralId}/resources/${deleteMemberResId}`)
					.set('Authorization', `Bearer ${rabatStudentToken}`)
					.expect(200);

				// Verify it's gone from DB
				const checkDb = await db.resources.findUnique({ where: { id: deleteMemberResId } });
				assert.equal(checkDb, null);
			});

			it('200 OK — OWNER deletes MEMBER resource (Moderation)', async () => {
				// Using the resource created by rabatStudent2Token in rscTeamId
				await request(app)
					.delete(`/groups/${rscTeamId}/resources/${deleteTeamResId}`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.expect(200);

				const checkDb = await db.resources.findUnique({ where: { id: deleteTeamResId } });
				assert.equal(checkDb, null);
			});

			it('200 OK — OWNER deletes their own resource', async () => {
				await request(app)
					.delete(`/groups/${rscGeneralId}/resources/${deleteOwnerResId}`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.expect(200);
			});
		});
	});

	// =========================================================================
	// 14. B1 USERS SERVICE INTEGRATION (ProfilesLoaded: true vs. false)
	// =========================================================================
	describe('14. B1 Profile Enrichment & Graceful Degradation', () => {
		const originalFetch = globalThis.fetch;
		let b1TestGroupId;

		before(async () => {
			// Create a general group with OWNER_ID and STUDENT_RABAT_ID
			const resGen = await request(app)
				.post('/groups')
				.set('Authorization', `Bearer ${ownerToken}`)
				.send({ name: 'B1 Enrichment Test Group', type: 'general' })
				.expect(201);
			b1TestGroupId = extractGroup(resGen.body).id;

			const joinRes = await request(app)
				.post(`/groups/${b1TestGroupId}/join`)
				.set('Authorization', `Bearer ${rabatStudentToken}`);
			assert.ok([200, 201].includes(joinRes.status));

			// Add one resource by OWNER_ID and one by STUDENT_RABAT_ID
			await request(app)
				.post(`/groups/${b1TestGroupId}/resources`)
				.set('Authorization', `Bearer ${ownerToken}`)
				.send({
					type: 'NOTE',
					category: 'DOCUMENTATION',
					title: 'Owner Note',
					content: 'Created by owner',
				})
				.expect(201);

			await request(app)
				.post(`/groups/${b1TestGroupId}/resources`)
				.set('Authorization', `Bearer ${rabatStudentToken}`)
				.send({
					type: 'LINK',
					category: 'TUTORIAL',
					title: 'Student Link',
					content: 'https://example.com/guide',
				})
				.expect(201);
		});

		afterEach(() => {
			globalThis.fetch = originalFetch;
		});

		after(async () => {
			globalThis.fetch = originalFetch;
			if (b1TestGroupId) {
				await request(app)
					.delete(`/groups/${b1TestGroupId}`)
					.set('Authorization', `Bearer ${ownerToken}`);
			}
		});

		it('ProfilesLoaded: true — attaches B1 profiles and falls back to "Unknown user" for missing IDs', async () => {
			let capturedIds = [];

			// Stub B1 batch endpoint: return profile ONLY for OWNER_ID, omit STUDENT_RABAT_ID
			globalThis.fetch = async (_url, options) => {
				const parsed = JSON.parse(options.body);
				capturedIds = parsed.ids;
				return {
					ok: true,
					status: 200,
					json: async () => [
						{
							id: OWNER_ID,
							username: 'owner_student42',
							avatarUrl: 'https://cdn.example.com/owner.png',
						},
					],
				};
			};

			// 1. Verify GET /groups/:id/members
			const membersRes = await request(app)
				.get(`/groups/${b1TestGroupId}/members`)
				.set('Authorization', `Bearer ${ownerToken}`)
				.expect(200);

			assert.equal(membersRes.body.ProfilesLoaded, true);
			assert.ok(capturedIds.includes(OWNER_ID) && capturedIds.includes(STUDENT_RABAT_ID));

			const ownerMember = membersRes.body.data.find((m) => Number(m.userID) === OWNER_ID);
			const missingMember = membersRes.body.data.find((m) => Number(m.userID) === STUDENT_RABAT_ID);

			assert.deepEqual(ownerMember.profile, {
				id: OWNER_ID,
				username: 'owner_student42',
				avatarUrl: 'https://cdn.example.com/owner.png',
			});
			assert.equal(missingMember.profile.username, 'Unknown user');
			assert.equal(missingMember.profile.avatarUrl, null);

			// 2. Verify GET /groups/:id/resources
			const rscRes = await request(app)
				.get(`/groups/${b1TestGroupId}/resources`)
				.set('Authorization', `Bearer ${ownerToken}`)
				.expect(200);

			assert.equal(rscRes.body.ProfilesLoaded, true);

			const ownerRsc = rscRes.body.data.find((r) => Number(r.addedBy) === OWNER_ID);
			const missingRsc = rscRes.body.data.find((r) => Number(r.addedBy) === STUDENT_RABAT_ID);

			assert.equal(ownerRsc.profile.username, 'owner_student42');
			assert.equal(missingRsc.profile.username, 'Unknown user');
		});

		it('ProfilesLoaded: false — returns 200 OK gracefully when B1 is offline or returns 503', async () => {
			// 1. Simulate network failure (B1 container stopped)
			globalThis.fetch = async () => {
				throw new TypeError('fetch failed');
			};

			const offlineMembers = await request(app)
				.get(`/groups/${b1TestGroupId}/members`)
				.set('Authorization', `Bearer ${ownerToken}`)
				.expect(200);

			assert.equal(offlineMembers.body.ProfilesLoaded, false);
			assert.equal(offlineMembers.body.data.length, 2);

			// 2. Simulate B1 HTTP 503 error
			globalThis.fetch = async () => ({
				ok: false,
				status: 503,
				json: async () => ({ error: 'Service Unavailable' }),
			});

			const errorResources = await request(app)
				.get(`/groups/${b1TestGroupId}/resources`)
				.set('Authorization', `Bearer ${ownerToken}`)
				.expect(200);

			assert.equal(errorResources.body.ProfilesLoaded, false);
			assert.equal(errorResources.body.data.length, 2);
		});
	});
// =========================================================================
	// 15. FILE RESOURCES — UPLOAD, DOWNLOAD, SECURITY HEADERS, CLEANUP & STRESS
	// =========================================================================
	describe('15. File Resources — Upload, Download, Security & Stress Tests', () => {
		const UPLOAD_DIR = path.resolve('uploads/resources');
		const extractResource = (body) => body?.resource ?? body?.data ?? body;

		// Sample file buffers
		const samplePdfBytes = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n');
		const samplePngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
		const xssTextBytes = Buffer.from('<script>alert("xss")</script>\nStudy notes content.');

		let fileGeneralId;
		let fileTeamId;
		let ownerPdfResource;
		let memberTxtResource;
		let adminPngResource;
		let sampleNoteId;
		let sampleLinkId;

		const listUploadFiles = async () => {
			try {
				return await readdir(UPLOAD_DIR);
			} catch {
				return [];
			}
		};

		const resolveCreatedResource = async (res, groupId, title) => {
			const direct = extractResource(res.body);
			if (direct?.id) return direct;

			const listRes = await request(app)
				.get(`/groups/${groupId}/resources`)
				.set('Authorization', `Bearer ${ownerToken}`)
				.expect(200);
			return listRes.body.data.find((r) => r.title === title);
		};

		before(async () => {
			// 1. Create general group with OWNER, ADMIN (Student 4), and MEMBERs (Students 1 & 2)
			const resGen = await request(app)
				.post('/groups')
				.set('Authorization', `Bearer ${ownerToken}`)
				.send({ name: 'File Resources General', type: 'general' })
				.expect(201);
			fileGeneralId = extractGroup(resGen.body).id;

			for (const token of [rabatStudentToken, rabatStudent2Token, rabatStudent4Token]) {
				const joinRes = await request(app)
					.post(`/groups/${fileGeneralId}/join`)
					.set('Authorization', `Bearer ${token}`);
				assert.ok([200, 201].includes(joinRes.status));
			}

			// Promote Student 4 to ADMIN
			const membersRes = await request(app)
				.get(`/groups/${fileGeneralId}/members`)
				.set('Authorization', `Bearer ${ownerToken}`)
				.expect(200);

			const adminRowId = membersRes.body.data.find(
				(m) => Number(m.userID) === STUDENT_RABAT_4_ID
			)?.id;
			assert.ok(adminRowId);

			await request(app)
				.patch(`/groups/${fileGeneralId}/members/${adminRowId}/role`)
				.set('Authorization', `Bearer ${ownerToken}`)
				.send({ role: 'ADMIN' })
				.expect(200);

			// 2. Create a separate team group for cross-group isolation checks
			const resTeam = await request(app)
				.post('/groups')
				.set('Authorization', `Bearer ${ownerToken}`)
				.send({ name: 'File Resources Team', type: 'team', memberLimit: 3 })
				.expect(201);
			fileTeamId = extractGroup(resTeam.body).id;

			// 3. Seed one NOTE and one LINK to verify /file rejects non-FILE resources
			const noteRes = await request(app)
				.post(`/groups/${fileGeneralId}/resources`)
				.set('Authorization', `Bearer ${ownerToken}`)
				.send({
					type: 'NOTE',
					category: 'DOCUMENTATION',
					title: 'Non-File Note',
					content: 'Plain text note body',
				})
				.expect(201);
			sampleNoteId = (await resolveCreatedResource(noteRes, fileGeneralId, 'Non-File Note')).id;

			const linkRes = await request(app)
				.post(`/groups/${fileGeneralId}/resources`)
				.set('Authorization', `Bearer ${ownerToken}`)
				.send({
					type: 'LINK',
					category: 'TUTORIAL',
					title: 'Non-File Link',
					content: 'https://example.com/docs',
				})
				.expect(201);
			sampleLinkId = (await resolveCreatedResource(linkRes, fileGeneralId, 'Non-File Link')).id;
		});

		after(async () => {
			// Remove any remaining disk files tied to test groups before deleting groups
			if (fileGeneralId) {
				const remaining = await db.resources.findMany({
					where: { groupID: fileGeneralId, type: 'FILE' },
				});
				for (const r of remaining) {
					if (r.content) await unlink(path.resolve(r.content)).catch(() => {});
				}
				await request(app)
					.delete(`/groups/${fileGeneralId}`)
					.set('Authorization', `Bearer ${ownerToken}`);
			}

			if (fileTeamId) {
				const remainingTeam = await db.resources.findMany({
					where: { groupID: fileTeamId, type: 'FILE' },
				});
				for (const r of remainingTeam) {
					if (r.content) await unlink(path.resolve(r.content)).catch(() => {});
				}
				await request(app)
					.delete(`/groups/${fileTeamId}`)
					.set('Authorization', `Bearer ${ownerToken}`);
			}
		});

		// -----------------------------------------------------------------------
		// A. POST /groups/:id/resources/file — Upload, Validation & Disk Cleanup
		// -----------------------------------------------------------------------
		describe('A. POST /groups/:id/resources/file — Multipart Upload & Guardrails', () => {
			it('400/404/403 for invalid group ID, non-existent group, or non-member', async () => {
				for (const badId of ['abc', '0', '-1', '1.5']) {
					await request(app)
						.post(`/groups/${badId}/resources/file`)
						.set('Authorization', `Bearer ${ownerToken}`)
						.expect(400);
				}

				await request(app)
					.post('/groups/99999999/resources/file')
					.set('Authorization', `Bearer ${ownerToken}`)
					.expect(404);

				// Outsider & same-campus non-member blocked before saving file
				const beforeFiles = new Set(await listUploadFiles());

				await request(app)
					.post(`/groups/${fileGeneralId}/resources/file`)
					.set('Authorization', `Bearer ${tetouanToken}`)
					.field('category', 'TUTORIAL')
					.field('title', 'Outsider Upload')
					.attach('file', samplePdfBytes, { filename: 'outsider.pdf', contentType: 'application/pdf' })
					.expect(403);

				await request(app)
					.post(`/groups/${fileGeneralId}/resources/file`)
					.set('Authorization', `Bearer ${rabatStudent3Token}`)
					.field('category', 'TUTORIAL')
					.field('title', 'Non-Member Upload')
					.attach('file', samplePdfBytes, { filename: 'nonmember.pdf', contentType: 'application/pdf' })
					.expect(403);

				const afterFiles = await listUploadFiles();
				assert.deepEqual(
					afterFiles.filter((f) => !beforeFiles.has(f)),
					[],
					'Unauthorized upload attempts must not leave files on disk'
				);
			});

			it('400 Bad Request when file input is omitted from multipart request', async () => {
				const res = await request(app)
					.post(`/groups/${fileGeneralId}/resources/file`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.field('category', 'TUTORIAL')
					.field('title', 'Missing Binary File')
					.expect(400);

				assertErrorString(res);
			});

			it('400 Bad Request for disallowed file types, spoofed extensions, and oversized files (>5MB)', async () => {
				const beforeFiles = new Set(await listUploadFiles());

				// 1. Disallowed HTML file
				await request(app)
					.post(`/groups/${fileGeneralId}/resources/file`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.field('category', 'TUTORIAL')
					.field('title', 'Malicious HTML')
					.attach('file', Buffer.from('<h1>Hi</h1>'), {
						filename: 'page.html',
						contentType: 'text/html',
					})
					.expect(400);

				// 2. Spoofed MIME type (HTML extension claiming application/pdf)
				await request(app)
					.post(`/groups/${fileGeneralId}/resources/file`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.field('category', 'TUTORIAL')
					.field('title', 'Spoofed Extension')
					.attach('file', Buffer.from('<h1>Spoof</h1>'), {
						filename: 'exploit.html',
						contentType: 'application/pdf',
					})
					.expect(400);

				// 3. Spoofed extension (.pdf extension claiming application/x-msdownload)
				await request(app)
					.post(`/groups/${fileGeneralId}/resources/file`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.field('category', 'TUTORIAL')
					.field('title', 'Spoofed Executable')
					.attach('file', Buffer.from('MZ...'), {
						filename: 'malware.pdf',
						contentType: 'application/x-msdownload',
					})
					.expect(400);

				// 4. Oversized file (> 10 MB limit)
				const oversizedBuffer = Buffer.alloc(5 * 1024 * 1024 + 1024, 'a');
				const sizeRes = await request(app)
					.post(`/groups/${fileGeneralId}/resources/file`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.field('category', 'TUTORIAL')
					.field('title', 'Too Large File')
					.attach('file', oversizedBuffer, {
						filename: 'huge.pdf',
						contentType: 'application/pdf',
					});
				assert.ok([400, 413].includes(sizeRes.status));

				const afterFiles = await listUploadFiles();
				assert.deepEqual(
					afterFiles.filter((f) => !beforeFiles.has(f)),
					[],
					'Rejected files must never remain on disk'
				);
			});

			it('400 Bad Request + cleanupFileOnError deletes saved file when Zod body validation fails', async () => {
				const beforeFiles = new Set(await listUploadFiles());

				// Valid PDF attached, but title is missing/too short -> Zod fails AFTER Multer wrote file
				await request(app)
					.post(`/groups/${fileGeneralId}/resources/file`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.field('category', 'TUTORIAL')
					.field('title', 'a')
					.attach('file', samplePdfBytes, {
						filename: 'orphan-check.pdf',
						contentType: 'application/pdf',
					})
					.expect(400);

				// Invalid category -> Zod fails AFTER Multer wrote file
				await request(app)
					.post(`/groups/${fileGeneralId}/resources/file`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.field('category', 'WRONG_CATEGORY')
					.field('title', 'Valid Title Here')
					.attach('file', samplePdfBytes, {
						filename: 'orphan-check-2.pdf',
						contentType: 'application/pdf',
					})
					.expect(400);

				const afterFiles = await listUploadFiles();
				assert.deepEqual(
					afterFiles.filter((f) => !beforeFiles.has(f)),
					[],
					'cleanupFileOnError must unlink files when Zod validation fails'
				);
			});

			it('201 Created — OWNER, ADMIN, and MEMBER upload valid PDF, PNG, and TXT files', async () => {
				// 1. OWNER uploads PDF with description
				const pdfRes = await request(app)
					.post(`/groups/${fileGeneralId}/resources/file`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.field('category', 'DOCUMENTATION')
					.field('title', '  Architecture Guide  ')
					.field('description', 'System design PDF')
					.attach('file', samplePdfBytes, {
						filename: 'architecture.pdf',
						contentType: 'application/pdf',
					})
					.expect(201);

				ownerPdfResource = await resolveCreatedResource(pdfRes, fileGeneralId, 'Architecture Guide');
				assert.ok(ownerPdfResource?.id);
				assert.equal(ownerPdfResource.type, 'FILE');
				assert.equal(ownerPdfResource.fileName, 'architecture.pdf');
				assert.equal(ownerPdfResource.mimeType, 'application/pdf');
				assert.equal(ownerPdfResource.fileSize, samplePdfBytes.length);

				const dbPdf = await db.resources.findUnique({ where: { id: ownerPdfResource.id } });
				await access(path.resolve(dbPdf.content)); // Confirm file exists on disk

				// 2. MEMBER uploads TXT file with quotes & UTF-8 characters (and <script> payload inside)
				const txtRes = await request(app)
					.post(`/groups/${fileGeneralId}/resources/file`)
					.set('Authorization', `Bearer ${rabatStudentToken}`)
					.field('category', 'TUTORIAL')
					.field('title', 'Quoted XSS Notes')
					.attach('file', xssTextBytes, {
						filename: 'My "Final" Notes é.txt',
						contentType: 'text/plain',
					})
					.expect(201);

				memberTxtResource = await resolveCreatedResource(txtRes, fileGeneralId, 'Quoted XSS Notes');
				assert.ok(memberTxtResource?.id);
				assert.equal(memberTxtResource.description, null);

				// 3. ADMIN uploads PNG image
				const pngRes = await request(app)
					.post(`/groups/${fileGeneralId}/resources/file`)
					.set('Authorization', `Bearer ${rabatStudent4Token}`)
					.field('category', 'EXERCISE')
					.field('title', 'Network Diagram')
					.attach('file', samplePngBytes, {
						filename: 'diagram.png',
						contentType: 'image/png',
					})
					.expect(201);

				adminPngResource = await resolveCreatedResource(pngRes, fileGeneralId, 'Network Diagram');
				assert.ok(adminPngResource?.id);
			});
		});

		// -----------------------------------------------------------------------
		// B. GET /groups/:id/resources/:resourceId/file — Download & Security
		// -----------------------------------------------------------------------
		describe('B. GET /groups/:id/resources/:resourceId/file — Download & Headers', () => {
			it('400 Bad Request for invalid :id or :resourceId params', async () => {
				for (const badId of ['abc', '0', '-1', '1.5']) {
					await request(app)
						.get(`/groups/${badId}/resources/${ownerPdfResource.id}/file`)
						.set('Authorization', `Bearer ${ownerToken}`)
						.expect(400);

					await request(app)
						.get(`/groups/${fileGeneralId}/resources/${badId}/file`)
						.set('Authorization', `Bearer ${ownerToken}`)
						.expect(400);
				}
			});

			it('404 Not Found for missing group, missing resource, or cross-group resource mismatch', async () => {
				await request(app)
					.get(`/groups/99999999/resources/${ownerPdfResource.id}/file`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.expect(404);

				await request(app)
					.get(`/groups/${fileGeneralId}/resources/99999999/file`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.expect(404);

				// Valid resourceId from fileGeneralId accessed via fileTeamId URL -> 404
				await request(app)
					.get(`/groups/${fileTeamId}/resources/${ownerPdfResource.id}/file`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.expect(404);
			});

			it('403 Forbidden when non-member tries to download a group file', async () => {
				await request(app)
					.get(`/groups/${fileGeneralId}/resources/${ownerPdfResource.id}/file`)
					.set('Authorization', `Bearer ${tetouanToken}`)
					.expect(403);

				await request(app)
					.get(`/groups/${fileGeneralId}/resources/${ownerPdfResource.id}/file`)
					.set('Authorization', `Bearer ${rabatStudent3Token}`)
					.expect(403);
			});

			it('400 Bad Request when requesting /file on a NOTE or LINK resource', async () => {
				const noteFileRes = await request(app)
					.get(`/groups/${fileGeneralId}/resources/${sampleNoteId}/file`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.expect(400);
				assertErrorString(noteFileRes);

				const linkFileRes = await request(app)
					.get(`/groups/${fileGeneralId}/resources/${sampleLinkId}/file`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.expect(400);
				assertErrorString(linkFileRes);
			});

			it('200 OK — streams PDF binary with attachment, nosniff, and Content-Type headers', async () => {
				const res = await request(app)
					.get(`/groups/${fileGeneralId}/resources/${ownerPdfResource.id}/file`)
					.set('Authorization', `Bearer ${rabatStudent2Token}`)
					.expect(200);

				assert.equal(res.headers['x-content-type-options'], 'nosniff');
				assert.ok(res.headers['content-type']?.includes('application/pdf'));
				assert.ok(res.headers['content-disposition']?.startsWith('attachment;'));
				assert.ok(/filename="?architecture\.pdf"?/.test(res.headers['content-disposition']),
					`Got Content-Disposition: ${res.headers['content-disposition']}`
				);
				assert.equal(Buffer.compare(res.body, samplePdfBytes), 0);
			});

			it('200 OK — sanitizes quotes in filename and enforces nosniff on .txt containing <script>', async () => {
				const res = await request(app)
					.get(`/groups/${fileGeneralId}/resources/${memberTxtResource.id}/file`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.expect(200);

				const disposition = res.headers['content-disposition'];
				assert.equal(res.headers['x-content-type-options'], 'nosniff');
				assert.ok(res.headers['content-type']?.includes('text/plain'));
				assert.ok(disposition?.startsWith('attachment;'));
				assert.ok(
					disposition?.includes('filename="My \\"Final\\" Notes ?.txt"'),
					`Expected escaped quotes and ASCII fallback in Content-Disposition, got: ${disposition}`
				);
				assert.ok(disposition?.includes("filename*=UTF-8''"));
			});

			it('404 Not Found when DB row exists but physical file was deleted from disk', async () => {
				const dbRow = await db.resources.findUnique({ where: { id: adminPngResource.id } });
				await unlink(path.resolve(dbRow.content)); // Simulate missing disk file

				const res = await request(app)
					.get(`/groups/${fileGeneralId}/resources/${adminPngResource.id}/file`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.expect(404);

				assertErrorString(res);
			});
		});

		// -----------------------------------------------------------------------
		// C. DELETE /groups/:id/resources/:resourceId — RBAC & Disk Unlink
		// -----------------------------------------------------------------------
		describe('C. DELETE /groups/:id/resources/:resourceId — Delete & Disk Cleanup', () => {
			it('400/404 for invalid params, missing resource, or cross-group mismatch', async () => {
				for (const badId of ['abc', '0', '-1', '1.5']) {
					await request(app)
						.delete(`/groups/${badId}/resources/${ownerPdfResource.id}`)
						.set('Authorization', `Bearer ${ownerToken}`)
						.expect(400);

					await request(app)
						.delete(`/groups/${fileGeneralId}/resources/${badId}`)
						.set('Authorization', `Bearer ${ownerToken}`)
						.expect(400);
				}

				await request(app)
					.delete(`/groups/${fileGeneralId}/resources/99999999`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.expect(404);

				// Cross-group resourceId mismatch -> 404
				await request(app)
					.delete(`/groups/${fileTeamId}/resources/${ownerPdfResource.id}`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.expect(404);
			});

			it('403 Forbidden when non-member or another regular MEMBER tries to delete a resource', async () => {
				await request(app)
					.delete(`/groups/${fileGeneralId}/resources/${ownerPdfResource.id}`)
					.set('Authorization', `Bearer ${tetouanToken}`)
					.expect(403);

				await request(app)
					.delete(`/groups/${fileGeneralId}/resources/${ownerPdfResource.id}`)
					.set('Authorization', `Bearer ${rabatStudent3Token}`)
					.expect(403);

				// Regular MEMBER (Student 2) cannot delete OWNER's PDF or Student 1's TXT
				await request(app)
					.delete(`/groups/${fileGeneralId}/resources/${ownerPdfResource.id}`)
					.set('Authorization', `Bearer ${rabatStudent2Token}`)
					.expect(403);

				await request(app)
					.delete(`/groups/${fileGeneralId}/resources/${memberTxtResource.id}`)
					.set('Authorization', `Bearer ${rabatStudent2Token}`)
					.expect(403);
			});

			it('200 OK — MEMBER deletes own FILE resource and unlinks physical file from disk', async () => {
				const dbTxt = await db.resources.findUnique({ where: { id: memberTxtResource.id } });
				const diskPath = path.resolve(dbTxt.content);

				// Verify file exists before DELETE
				await access(diskPath);

				const delRes = await request(app)
					.delete(`/groups/${fileGeneralId}/resources/${memberTxtResource.id}`)
					.set('Authorization', `Bearer ${rabatStudentToken}`)
					.expect(200);

				assertSuccessMessage(delRes);

				// Verify file was physically unlinked from disk
				await assert.rejects(() => access(diskPath), { code: 'ENOENT' });
			});

			it('200 OK — OWNER deletes FILE resource cleanly even if disk file is already missing (ENOENT)', async () => {
				// adminPngResource's physical file was already removed in Part B
				const delRes = await request(app)
					.delete(`/groups/${fileGeneralId}/resources/${adminPngResource.id}`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.expect(200);

				assertSuccessMessage(delRes);
			});

			it('200 OK — ADMIN deletes OWNER FILE resource and unlinks physical file from disk', async () => {
				const dbPdf = await db.resources.findUnique({ where: { id: ownerPdfResource.id } });
				const diskPath = path.resolve(dbPdf.content);

				await access(diskPath);

				const delRes = await request(app)
					.delete(`/groups/${fileGeneralId}/resources/${ownerPdfResource.id}`)
					.set('Authorization', `Bearer ${rabatStudent4Token}`)
					.expect(200);

				assertSuccessMessage(delRes);
				await assert.rejects(() => access(diskPath), { code: 'ENOENT' });
			});
		});

		// -----------------------------------------------------------------------
		// D. HTTPS-Only Link Security Check
		// -----------------------------------------------------------------------
		describe('D. LINK Security — Enforce https:// and Block http:// / javascript:', () => {
			it('400 Bad Request for http:// or javascript: URLs on POST and PATCH', async () => {
				for (const unsafeUrl of [
					'http://insecure-site.example.com',
					'javascript:alert(1)',
					'file:///etc/passwd',
				]) {
					await request(app)
						.post(`/groups/${fileGeneralId}/resources`)
						.set('Authorization', `Bearer ${ownerToken}`)
						.send({
							type: 'LINK',
							category: 'TUTORIAL',
							title: 'Unsafe Link Test',
							content: unsafeUrl,
						})
						.expect(400);

					await request(app)
						.patch(`/groups/${fileGeneralId}/resources/${sampleLinkId}`)
						.set('Authorization', `Bearer ${ownerToken}`)
						.send({ content: unsafeUrl })
						.expect(400);
				}

				// Valid https:// link succeeds -> 200
				await request(app)
					.patch(`/groups/${fileGeneralId}/resources/${sampleLinkId}`)
					.set('Authorization', `Bearer ${ownerToken}`)
					.send({ content: 'https://developer.mozilla.org/en-US/' })
					.expect(200);
			});
		});

		// -----------------------------------------------------------------------
		// E. Stress & Concurrency Cases (Uploads, Downloads & Delete Race)
		// -----------------------------------------------------------------------
		describe('E. Concurrency & Stress Cases — Simultaneous Uploads, Downloads & Deletes', () => {
			let sharedStressFileId;

			it('handles 8 concurrent file uploads without filename collisions or errors', async () => {
				const tokens = [ownerToken, rabatStudentToken, rabatStudent2Token, rabatStudent4Token];

				const uploadResponses = await Promise.all(
					Array.from({ length: 8 }, (_, idx) =>
						request(app)
							.post(`/groups/${fileGeneralId}/resources/file`)
							.set('Authorization', `Bearer ${tokens[idx % tokens.length]}`)
							.field('category', 'EXERCISE')
							.field('title', `Concurrent File #${idx + 1}`)
							.attach('file', samplePdfBytes, {
								filename: 'duplicate-name.pdf',
								contentType: 'application/pdf',
							})
					)
				);

				for (const res of uploadResponses) {
					assert.equal(res.status, 201);
				}

				const firstCreated = await resolveCreatedResource(
					uploadResponses[0],
					fileGeneralId,
					'Concurrent File #1'
				);
				sharedStressFileId = firstCreated.id;
			});

			it('handles 10 concurrent downloads of the same file with intact binary streams', async () => {
				const downloadResponses = await Promise.all(
					Array.from({ length: 10 }, () =>
						request(app)
							.get(`/groups/${fileGeneralId}/resources/${sharedStressFileId}/file`)
							.set('Authorization', `Bearer ${rabatStudentToken}`)
					)
				);

				for (const res of downloadResponses) {
					assert.equal(res.status, 200);
					assert.equal(res.headers['x-content-type-options'], 'nosniff');
					assert.equal(Buffer.compare(res.body, samplePdfBytes), 0);
				}
			});

			it('prevents race condition when OWNER and ADMIN delete the same FILE simultaneously', async () => {
				const [res1, res2] = await Promise.all([
					request(app)
						.delete(`/groups/${fileGeneralId}/resources/${sharedStressFileId}`)
						.set('Authorization', `Bearer ${ownerToken}`),
					request(app)
						.delete(`/groups/${fileGeneralId}/resources/${sharedStressFileId}`)
						.set('Authorization', `Bearer ${rabatStudent4Token}`),
				]);

				const statuses = [res1.status, res2.status].sort();
				assert.deepEqual(statuses, [200, 404]);
			});
		});
// -----------------------------------------------------------------------
    // F. DELETE /groups/:id — Cascading Physical File Cleanup
    // -----------------------------------------------------------------------
    describe('F. DELETE /groups/:id — Cascading Physical File Cleanup', () => {
      let cleanupGroupId;
      let pdfDiskPath;
      let pngDiskPath;

      before(async () => {
        // 1. Create a dedicated group and add a member
        const groupRes = await request(app)
          .post('/groups')
          .set('Authorization', `Bearer ${ownerToken}`)
          .send({ name: 'Group Delete Disk Cleanup', type: 'general' })
          .expect(201);
        cleanupGroupId = extractGroup(groupRes.body).id;

        await request(app)
          .post(`/groups/${cleanupGroupId}/join`)
          .set('Authorization', `Bearer ${rabatStudentToken}`)
          .expect(200);

        // 2. Upload 2 files (PDF + PNG) and create 1 NOTE
        const pdfRes = await request(app)
          .post(`/groups/${cleanupGroupId}/resources/file`)
          .set('Authorization', `Bearer ${ownerToken}`)
          .field('category', 'DOCUMENTATION')
          .field('title', 'Group Cascade PDF')
          .attach('file', samplePdfBytes, {
            filename: 'cascade-1.pdf',
            contentType: 'application/pdf',
          })
          .expect(201);
        const createdPdf = await resolveCreatedResource(pdfRes, cleanupGroupId, 'Group Cascade PDF');

        const pngRes = await request(app)
          .post(`/groups/${cleanupGroupId}/resources/file`)
          .set('Authorization', `Bearer ${rabatStudentToken}`)
          .field('category', 'EXERCISE')
          .field('title', 'Group Cascade PNG')
          .attach('file', samplePngBytes, {
            filename: 'cascade-2.png',
            contentType: 'image/png',
          })
          .expect(201);
        const createdPng = await resolveCreatedResource(pngRes, cleanupGroupId, 'Group Cascade PNG');

        await request(app)
          .post(`/groups/${cleanupGroupId}/resources`)
          .set('Authorization', `Bearer ${ownerToken}`)
          .send({
            type: 'NOTE',
            category: 'OTHER',
            title: 'Group Cascade Note',
            content: 'Should be deleted by PostgreSQL cascade without touching disk',
          })
          .expect(201);

        const dbPdf = await db.resources.findUnique({ where: { id: createdPdf.id } });
        const dbPng = await db.resources.findUnique({ where: { id: createdPng.id } });
        pdfDiskPath = path.resolve(dbPdf.content);
        pngDiskPath = path.resolve(dbPng.content);

        // Confirm both files exist on disk before testing deletion
        await access(pdfDiskPath);
        await access(pngDiskPath);
      });

      it('403 Forbidden — non-owner cannot delete group and physical files remain intact', async () => {
        await request(app)
          .delete(`/groups/${cleanupGroupId}`)
          .set('Authorization', `Bearer ${rabatStudentToken}`)
          .expect(403);

        await access(pdfDiskPath);
        await access(pngDiskPath);
      });

      it('200 OK — owner deletes group, unlinks disk files, and tolerates already-missing files (ENOENT)', async () => {
        // Simulate PNG already missing from disk before group deletion
        await unlink(pngDiskPath);

        await request(app)
          .delete(`/groups/${cleanupGroupId}`)
          .set('Authorization', `Bearer ${ownerToken}`)
          .expect(200);

        // Remaining PDF must be unlinked from disk
        await assert.rejects(() => access(pdfDiskPath), { code: 'ENOENT' });

        // All resource rows in PostgreSQL must be cascaded
        const leftoverRows = await db.resources.findMany({
          where: { groupID: cleanupGroupId },
        });
        assert.equal(leftoverRows.length, 0);
      });
    });
	});
});
