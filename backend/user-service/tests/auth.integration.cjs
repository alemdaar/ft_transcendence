const assert = require("node:assert/strict");
const { test } = require("node:test");
const { once } = require("node:events");
const { readdir, readFile, mkdtemp, rm } = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { Client } = require("pg");
const { createServer } = require("node:http");
const { io: connectSocket } = require("socket.io-client");
require("dotenv").config({ quiet: true });

function stub(path, exports) {
    const id = require.resolve(path);
    require.cache[id] = { id, filename: id, loaded: true, exports };
}

// Creates and drops a separate database; never runs migrations against DATABASE_URL itself.
test("PostgreSQL authentication integration", async t => {
    const adminUrl = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;
    assert.ok(adminUrl, "Set TEST_DATABASE_URL or DATABASE_URL to a PostgreSQL account with CREATEDB permission");
    const admin = new Client({ connectionString: adminUrl, connectionTimeoutMillis: 3000 });
    await admin.connect();
    const dbName = `user_service_test_${crypto.randomBytes(8).toString("hex")}`;
    let dbCreated = false;
    let migrationClient, prisma, store, server, io;
    t.after(async () => {
        if (io)
            await new Promise(resolve => io.close(resolve));
        else if (server)
            await new Promise(resolve => server.close(resolve));
        if (store) await store.close();
        if (prisma) await prisma.$disconnect();
        if (migrationClient) await migrationClient.end();
        if (dbCreated) await admin.query(`DROP DATABASE "${dbName}" WITH (FORCE)`);
        await admin.end();
    });
    await admin.query(`CREATE DATABASE "${dbName}"`);
    dbCreated = true;
    const testUrl = new URL(adminUrl);
    testUrl.pathname = `/${dbName}`;
    process.env.DATABASE_URL = testUrl.href;
    process.env.SESSION_SECRET = "integration-session-secret-32-characters-long";
    process.env.JWT_SECRET = "integration-jwt-secret-32-characters-long";
    process.env.FRONTEND_URL = "http://localhost:5173/";
    process.env.TRUST_PROXY = "loopback";
    process.env.NODE_ENV = "test";
    process.env.FORTYTWO_CLIENT_ID = "test-client";
    process.env.FORTYTWO_CLIENT_SECRET = "test-secret";
    process.env.FORTYTWO_REDIRECT_URI = "http://localhost:5173/auth/42/callback";
    migrationClient = new Client({ connectionString: testUrl.href });
    await migrationClient.connect();
    const migrations = (await readdir("prisma/migrations", { withFileTypes: true })).filter(e => e.isDirectory()).map(e => e.name).sort();
    for (const migration of migrations) await migrationClient.query(await readFile(`prisma/migrations/${migration}/migration.sql`, "utf8"));

    const emails = [];
    let failMail = false;
    stub("../src/services/email.service.ts", {
        sendVerificationEmail: async (email, value) => {
            if (failMail) throw new (require("../src/lib/http-error.ts").HttpError)(503, "Email unavailable");
            emails.push({ kind: "verify", email, value });
        },
        sendPasswordResetEmail: async (email, value) => {
            if (failMail) throw new (require("../src/lib/http-error.ts").HttpError)(503, "Email unavailable");
            emails.push({ kind: "reset", email, value });
        }
    });
    const profileIds = new Map();
    function profile(login) {
        if (!profileIds.has(login)) profileIds.set(login, profileIds.size + 100);
        return { id: profileIds.get(login), login, email: `${login}@student.1337.ma`, displayname: login, location: null, campus: [{ id: 1, name: "1337" }] };
    }
    let lookupHook;
    let oauthProfile = profile("oauthstudent");
    const real42 = require("../src/services/fortytwo.service.ts");
    stub("../src/services/fortytwo.service.ts", {
        ...real42,
        get42UserByLogin: async login => { if (lookupHook) await lookupHook(login); return profile(login); },
        fetch42: async path => new Response(JSON.stringify(path === "/oauth/token" ? { access_token: "test-provider-token" } : oauthProfile), { status: 200, headers: { "Content-Type": "application/json" } })
    });
    const avatarTestDir = await mkdtemp(
        path.join(os.tmpdir(), "user-avatar-tests-")
    );

    process.env.AVATAR_UPLOAD_DIR = avatarTestDir;

    t.after(async () => {
        await rm(avatarTestDir, {
            recursive: true,
            force: true
        });
    });
    // Real HTTP test doubles for the two internal deletion endpoints.
    const groupCleanupCalls = [];
    const studyCleanupCalls = [];
    let failStudyCleanup = false;
    async function mockCleanupService(secret, calls, shouldFail) {
        const mock = createServer((req, res) => {
            const match = /^\/internal\/users\/([1-9][0-9]*)$/.exec(req.url || "");
            if (req.method !== "DELETE" || !match) {
                res.writeHead(404).end();
                return;
            }
            if (req.headers.authorization !== `Bearer ${secret}`) {
                res.writeHead(401).end();
                return;
            }
            calls.push(Number(match[1]));
            res.writeHead(shouldFail() ? 503 : 204).end();
        });
        mock.listen(0, "127.0.0.1");
        await once(mock, "listening");
        t.after(async () => {
            await new Promise(resolve => mock.close(resolve));
        });
        return `http://127.0.0.1:${mock.address().port}`;
    }

    process.env.GROUP_DELETION_SECRET = "test-group-deletion-secret-32-characters";
    process.env.STUDY_DELETION_SECRET = "test-study-deletion-secret-32-characters";
    process.env.GROUP_SERVICE_URL = await mockCleanupService(
        process.env.GROUP_DELETION_SECRET, groupCleanupCalls, () => false
    );
    process.env.STUDY_SERVICE_URL = await mockCleanupService(
        process.env.STUDY_DELETION_SECRET, studyCleanupCalls, () => failStudyCleanup
    );

    const { processAccountDeletionJobs } = require("../src/services/account-deletion.service.ts");
    const app = require("../src/app.ts").default;
    prisma = require("../src/lib/prisma.ts").prisma;
    store = require("../src/config/session.ts").sessionStore;
    const { createSocketServer } = require("../src/socket.ts");

    server = createServer(app);
    io = createSocketServer(server);

    app.locals.io = io;

    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const base = `http://127.0.0.1:${server.address().port}`;
    let ip = 0;
    async function request(path, options = {}) {
        ip += 1;
        const headers = { "X-Forwarded-For": `10.0.${Math.floor(ip / 250)}.${ip % 250 + 1}`, ...options.headers };
        if (options.cookie) headers.Cookie = options.cookie;
        if (options.body !== undefined) headers["Content-Type"] = "application/json";
        const response = await fetch(`${base}${path}`, {
            method: options.method || (options.body !== undefined ? "POST" : "GET"),
            headers, body: options.body === undefined ? undefined : JSON.stringify(options.body), redirect: "manual"
        });
        const raw = await response.text();
        const data = response.headers.get("content-type")?.includes("application/json") ? JSON.parse(raw) : raw;
        return { status: response.status, data, headers: response.headers, cookie: response.headers.get("set-cookie")?.split(";")[0] };
    }
    const email = login => `${login}@student.1337.ma`;
    const password = "testPassword123!";
    const registration = login => ({ email: email(login), password, confirmpassword: password });
    const lastMail = (kind, address) => emails.findLast(m => m.kind === kind && m.email === address).value;
    async function create(login) {
        assert.equal((await request("/auth/register", {
            body: registration(login)
        })).status, 201);

        const result = await request("/auth/verify-email", {
            body: {
                email: email(login),
                code: lastMail("verify", email(login))
            }
        });

        assert.equal(result.status, 200);
        assert.ok(result.cookie);

        const state = new URL(result.data.authorizationUrl)
            .searchParams.get("state");

        const previousProfile = oauthProfile;
        oauthProfile = profile(login);

        try {
            const callback = await request(
                `/auth/42/callback?code=test&state=${state}`,
                { cookie: result.cookie }
            );

            assert.equal(callback.status, 302);

            const me = await request("/auth/me", {
                cookie: callback.cookie
            });

            assert.equal(me.status, 200);
            return me.data.user;
        } finally {
            oauthProfile = previousProfile;
        }
    }
    async function loginAs(login, currentPassword = password) {
        const result = await request("/auth/login", { body: { email: email(login), password: currentPassword } });
        assert.equal(result.status, 200, JSON.stringify(result.data));
        assert.ok(result.cookie);
        return result.cookie;
    }
    async function accessToken(cookie) {
        const result = await request("/auth/token", { method: "POST", cookie });
        assert.equal(result.status, 200);
        return result.data.accessToken;
    }
    const bearer = token => ({ Authorization: `Bearer ${token}` });

    await t.test("friendship database constraints prevent invalid relationships", async () => {
        const first = await create("friendone");
        const second = await create("friendtwo");

        const insertFriendship = (senderId, receiverId) =>
            migrationClient.query(
                `INSERT INTO "Friendship"
                    ("senderId", "receiverId", "updatedAt")
                 VALUES ($1, $2, NOW())`,
                [senderId, receiverId]
            );

        // Self-request
        await assert.rejects(
            insertFriendship(first.id, first.id),
            { code: "23514" }
        );

        // Valid friendship
        await insertFriendship(first.id, second.id);

        // Duplicate request
        await assert.rejects(
            insertFriendship(first.id, second.id),
            { code: "23505" }
        );

        // Duplicate request in reverse direction
        await assert.rejects(
            insertFriendship(second.id, first.id),
            { code: "23505" }
        );
    });

    await t.test("users can send friend requests", async () => {
        const sender = await create("requestsender");
        const receiver = await create("requestreceiver");

        const cookie = await loginAs("requestsender");

        const response = await request("/friends/requests", {
            method: "POST",
            cookie,
            body: { receiverId: receiver.id }
        });

        assert.equal(response.status, 201);
        assert.equal(response.data.friendship.senderId, sender.id);
        assert.equal(response.data.friendship.receiverId, receiver.id);
        assert.equal(response.data.friendship.status, "PENDING");
    });

    await t.test("invalid friend requests are rejected", async () => {
        const sender = await create("invalidsender");
        const receiver = await create("invalidreceiver");

        const cookie = await loginAs("invalidsender");
        const receiverCookie = await loginAs("invalidreceiver");

        // Unauthenticated request
        assert.equal((await request("/friends/requests", {
            body: { receiverId: receiver.id }
        })).status, 401);

        // Self-request
        assert.equal((await request("/friends/requests", {
            cookie,
            body: { receiverId: sender.id }
        })).status, 400);

        // Nonexistent user
        assert.equal((await request("/friends/requests", {
            cookie,
            body: { receiverId: 2147483647 }
        })).status, 404);

        // Valid request
        assert.equal((await request("/friends/requests", {
            cookie,
            body: { receiverId: receiver.id }
        })).status, 201);

        // Duplicate request
        assert.equal((await request("/friends/requests", {
            cookie,
            body: { receiverId: receiver.id }
        })).status, 409);

        // Reverse duplicate request
        assert.equal((await request("/friends/requests", {
            cookie: receiverCookie,
            body: { receiverId: sender.id }
        })).status, 409);
    });

    await t.test("batch user lookup authenticates and returns public profiles in requested order", async () => {
        const first = await create("batchone");
        const second = await create("batchtwo");
        await prisma.user.update({
            where: { id: second.id },
            data: { avatarUrl: "https://example.com/batch-avatar.jpg" }
        });

        const cookie = await loginAs("batchone");
        const token = await accessToken(cookie);
        const body = { ids: [second.id, 2147483647, first.id, second.id] };

        assert.equal((await request("/users/batch", { body })).status, 401);
        assert.equal((await request("/users/batch", {
            body, headers: bearer("invalid-token")
        })).status, 401);

        const response = await request("/users/batch", {
            body, headers: bearer(token)
        });
        assert.equal(response.status, 200);
        assert.deepEqual(response.data, [
            { id: second.id, username: "batchtwo", avatarUrl: "https://example.com/batch-avatar.jpg" },
            { id: first.id, username: "batchone", avatarUrl: null }
        ]);

        const viaSession = await request("/users/batch", {
            body: { ids: [first.id] }, cookie
        });
        assert.equal(viaSession.status, 200);
        assert.deepEqual(viaSession.data, [
            { id: first.id, username: "batchone", avatarUrl: null }
        ]);
    });

    await t.test("batch user lookup rejects invalid IDs and supports empty lists", async () => {
        const cookie = await loginAs("batchone");
        const token = await accessToken(cookie);
        const headers = bearer(token);

        const invalidBodies = [
            {},
            { ids: "1" },
            { ids: [0] },
            { ids: [-1] },
            { ids: [1.5] },
            { ids: ["1"] },
            { ids: [2147483648] },
            { ids: [], unexpected: true }
        ];

        for (const body of invalidBodies) {
            const response = await request("/users/batch", { headers, body });
            assert.equal(response.status, 400, JSON.stringify(body).slice(0, 100));
        }

        const empty = await request("/users/batch", {
            headers, body: { ids: [] }
        });

        assert.equal(empty.status, 200);
        assert.deepEqual(empty.data, []);

        const largeBatch = await request("/users/batch", {
            headers,
            body: {
                ids: Array.from({ length: 101 }, (_, i) => i + 1)
            }
        });

        assert.equal(largeBatch.status, 200);
        assert.ok(Array.isArray(largeBatch.data));
    });

    await t.test("avatar upload requires authentication", async () => {
        const form = new FormData();

        form.set(
            "avatar",
            new Blob(["test"], { type: "image/png" }),
            "avatar.png"
        );

        const response = await fetch(`${base}/auth/me/avatar`, {
            method: "POST",
            body: form
        });

        assert.equal(response.status, 401);
    });

    await t.test("authenticated user can upload avatar", async () => {
        await create("avatarstudent");
        const cookie = await loginAs("avatarstudent");

        const sharp = require("sharp");
        const image = await sharp({
            create: {
                width: 20,
                height: 20,
                channels: 3,
                background: "#00AA99"
            }
        }).png().toBuffer();

        const form = new FormData();
        form.set("avatar", new Blob([image], {
            type: "image/png"
        }), "avatar.png");

        const response = await fetch(`${base}/auth/me/avatar`, {
            method: "POST",
            headers: { Cookie: cookie },
            body: form
        });

        const data = await response.json();

        assert.equal(response.status, 200);
        assert.ok(data.user.avatarUrl.startsWith("/auth/avatars/"));

        const imageResponse = await fetch(
            `${base}${data.user.avatarUrl}`
        );

        assert.equal(imageResponse.status, 200);
        const contentType = imageResponse.headers.get("content-type");
        assert.ok(contentType?.includes("image/webp"));
        // Remove test image from local storage.
        const { unlink } = require("node:fs/promises");
        const path = require("node:path");
        const { avatarDir } = require("../src/services/avatar.service.ts");

        await unlink(path.join(
            avatarDir,
            path.basename(data.user.avatarUrl)
        ));
    });

    await t.test("avatar uploads are rate limited per account", async () => {
        await create("avatarlimit");
        const cookie = await loginAs("avatarlimit");

        for (let i = 0; i < 6; i++) {
            const response = await request("/auth/me/avatar", {
                method: "POST",
                cookie
            });

            assert.equal(response.status, i < 5 ? 400 : 429);
        }
    });

    await t.test("avatar replacement removes old image", async t => {
        const sharp = require("sharp");
        const path = require("node:path");
        const { access, unlink } = require("node:fs/promises");
        const { avatarDir } = require("../src/services/avatar.service.ts");

        await create("avatarreplace");
        const cookie = await loginAs("avatarreplace");
        const urls = [];

        t.after(async () => {
            for (const url of urls) {
                await unlink(path.join(avatarDir, path.basename(url)))
                    .catch(() => {});
            }
        });

        async function upload(color) {
            const image = await sharp({
                create: {
                    width: 20, height: 20, channels: 3,
                    background: color
                }
            }).png().toBuffer();

            const form = new FormData();
            form.set("avatar", new Blob([image], {
                type: "image/png"
            }), "avatar.png");

            const response = await fetch(`${base}/auth/me/avatar`, {
                method: "POST",
                headers: { Cookie: cookie },
                body: form
            });

            assert.equal(response.status, 200);

            const { user } = await response.json();
            urls.push(user.avatarUrl);
            return user.avatarUrl;
        }

        const first = await upload("#ff0000");
        const second = await upload("#0000ff");

        assert.notEqual(first, second);

        await assert.rejects(
            access(path.join(avatarDir, path.basename(first))),
            { code: "ENOENT" }
        );

        await access(path.join(avatarDir, path.basename(second)));

        assert.equal((await fetch(`${base}${first}`)).status, 404);
        assert.equal((await fetch(`${base}${second}`)).status, 200);
    });

    await t.test("invalid avatar images are rejected", async () => {
        await create("avatarinvalid");
        const cookie = await loginAs("avatarinvalid");

        const form = new FormData();
        form.set(
            "avatar",
            new Blob(["not a real image"], { type: "image/png" }),
            "fake.png"
        );

        const response = await fetch(`${base}/auth/me/avatar`, {
            method: "POST",
            headers: { Cookie: cookie },
            body: form
        });

        assert.equal(response.status, 400);
    });

    await t.test("avatar uploads larger than 3 MB are rejected", async () => {
        await create("avatarlarge");
        const cookie = await loginAs("avatarlarge");

        const form = new FormData();

        form.set(
            "avatar",
            new Blob(
                [Buffer.alloc(3 * 1024 * 1024 + 1)],
                { type: "image/png" }
            ),
            "large.png"
        );

        const response = await fetch(`${base}/auth/me/avatar`, {
            method: "POST",
            headers: { Cookie: cookie },
            body: form
        });

        assert.equal(response.status, 413);
    });

    async function uploadCleanupTestAvatar(cookie) {
        const sharp = require("sharp");

        const image = await sharp({
            create: {
                width: 20,
                height: 20,
                channels: 3,
                background: "#0099ff"
            }
        }).png().toBuffer();

        const form = new FormData();

        form.set(
            "avatar",
            new Blob([image], { type: "image/png" }),
            "test.png"
        );

        const response = await fetch(`${base}/auth/me/avatar`, {
            method: "POST",
            headers: { Cookie: cookie },
            body: form
        });

        assert.equal(response.status, 200);

        const data = await response.json();
        return data.user.avatarUrl;
    }

    await t.test("account deletion removes local avatar", async () => {
        await create("avatardelete");
        const cookie = await loginAs("avatardelete");

        const avatarUrl = await uploadCleanupTestAvatar(cookie);

        const { avatarDir } = require("../src/services/avatar.service.ts");
        const { access } = require("node:fs/promises");

        const filePath = path.join(avatarDir, path.basename(avatarUrl));

        await access(filePath);

        const response = await request("/auth/me", {
            method: "DELETE",
            cookie,
            body: {
                confirmation: "DELETE",
                currentPassword: password
            }
        });

        assert.equal(response.status, 202);
        await processAccountDeletionJobs();

        await assert.rejects(access(filePath), {
            code: "ENOENT"
        });
    });

    await t.test("removing profile avatar deletes old local avatar", async () => {
        await create("avatarprofile");
        const cookie = await loginAs("avatarprofile");

        const avatarUrl = await uploadCleanupTestAvatar(cookie);

        const { avatarDir } = require("../src/services/avatar.service.ts");
        const { access } = require("node:fs/promises");

        const filePath = path.join(avatarDir, path.basename(avatarUrl));

        await access(filePath);

        const response = await request("/auth/me", {
            method: "PATCH",
            cookie,
            body: {
                avatarUrl: null
            }
        });

        assert.equal(response.status, 200);
        assert.equal(response.data.user.avatarUrl, null);

        await assert.rejects(access(filePath), {
            code: "ENOENT"
        });
    });

    await t.test("JSON errors, origin checks and anonymous access", async () => {
        assert.equal((await request("/auth/me")).status, 401);
        assert.equal((await request("/auth/token", { method: "POST" })).status, 401);
        assert.equal((await request("/auth/login", { body: registration("origin"), headers: { Origin: "https://attacker.example" } })).status, 403);
        const invalid = await fetch(`${base}/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{" });
        assert.equal(invalid.status, 400);
        const large = await request("/auth/login", { body: { value: "x".repeat(17000) } });
        assert.equal(large.status, 413);
    });

    await t.test("registration normalization, shared cooldown and concurrent resends", async () => {
        const address = email("resendstudent");
        assert.equal((await request("/auth/register", { body: { ...registration("resendstudent"), email: ` ${address.toUpperCase()} ` } })).status, 201);
        const original = await prisma.pendingRegistration.findUnique({ where: { email: address } });
        assert.notEqual(original.passwordHash, password);
        assert.equal(await prisma.user.count({ where: { email: address } }), 0);
        assert.equal((await request("/auth/register", { body: registration("resendstudent") })).status, 429);
        const early = await request("/auth/resend-code", { body: { email: address } });
        assert.equal(early.status, 429);
        assert.ok(Number(early.headers.get("Retry-After")) > 0);
        await prisma.pendingRegistration.update({ where: { email: address }, data: { codeSentAt: new Date(Date.now() - 60001) } });
        assert.equal((await request("/auth/register", { body: registration("resendstudent") })).status, 409);
        const before = emails.length;
        const results = await Promise.all([1, 2].map(() => request("/auth/resend-code", { body: { email: address } })));
        assert.deepEqual(results.map(r => r.status).sort(), [200, 429]);
        assert.equal(emails.length, before + 1);
        const pending = await prisma.pendingRegistration.findUnique({ where: { email: address } });
        assert.equal(pending.passwordHash, original.passwordHash);
        assert.equal(pending.expiresAt.getTime() - pending.codeSentAt.getTime(), 300000);
        const unknownBefore = emails.length;
        assert.equal((await request("/auth/resend-code", { body: { email: email("unknown") } })).status, 200);
        assert.equal(emails.length, unknownBefore);
    });

    await t.test("simultaneous verification allows only one successful verification", async () => {
        const address = email("concurrentstudent");

        await request("/auth/register", {
            body: registration("concurrentstudent")
        });

        const code = lastMail("verify", address);

        const results = await Promise.all(
            [1, 2].map(() => request("/auth/verify-email", {
                body: { email: address, code }
            }))
        );

        assert.equal(results.filter(r => r.status === 200).length, 1);
        assert.equal(results.filter(r => r.status === 400).length, 1);

        assert.equal(await prisma.user.count({
            where: { email: address }
        }), 0);

        const pending = await prisma.pendingRegistration.findUnique({
            where: { email: address }
        });

        assert.ok(pending.emailVerifiedAt);
    });

    await t.test("resend does not invalidate a verified registration", async () => {
        const address = "personal@example.com";

        assert.equal((await request("/auth/register", {
            body: {
                ...registration("stalestudent"),
                email: address
            }
        })).status, 201);

        const verification = await request("/auth/verify-email", {
            body: {
                email: address,
                code: lastMail("verify", address)
            }
        });

        assert.equal(verification.status, 200);

        const before = await prisma.pendingRegistration.findUnique({
            where: { email: address }
        });

        assert.equal((await request("/auth/resend-code", {
            body: { email: address }
        })).status, 200);

        const after = await prisma.pendingRegistration.findUnique({
            where: { email: address }
        });

        assert.deepEqual(after, before);

        const state = new URL(verification.data.authorizationUrl)
            .searchParams.get("state");

        assert.equal(await prisma.user.count({
            where: { email: address }
        }), 0);

        // Correct state but no session
        assert.equal((await request(
            `/auth/42/callback?code=test&state=${state}`
        )).status, 400);

        // Correct session but invalid state
        assert.equal((await request(
            "/auth/42/callback?code=test&state=invalid",
            { cookie: verification.cookie }
        )).status, 400);
        const previousProfile = oauthProfile;
        oauthProfile = profile("stalestudent");

        try {
            const callback = await request(
                `/auth/42/callback?code=test&state=${state}`,
                { cookie: verification.cookie }
            );

            assert.equal(callback.status, 302);

            const user = await prisma.user.findUnique({
                where: { email: address }
            });

            assert.equal(user.username, "stalestudent");

            assert.equal(await prisma.pendingRegistration.count({
                where: { email: address }
            }), 0);
            // Login using personal email and password
            const passwordLogin = await request("/auth/login", {
                body: {
                    email: address,
                    password
                }
            });

            assert.equal(passwordLogin.status, 200);
            assert.equal(passwordLogin.data.user.id, user.id);

            // Login using 42 OAuth
            const start = await request("/auth/42");

            const loginState = new URL(start.headers.get("location"))
                .searchParams.get("state");

            const oauthLogin = await request(
                `/auth/42/callback?code=test&state=${loginState}`,
                { cookie: start.cookie }
            );

            assert.equal(oauthLogin.status, 302);

            const me = await request("/auth/me", {
                cookie: oauthLogin.cookie
            });

            assert.equal(me.status, 200);
            assert.equal(me.data.user.id, user.id);
            assert.equal(me.data.user.email, address);

            // Ensure no duplicate account was created
            assert.equal(await prisma.user.count({
                where: { intraId: user.intraId }
            }), 1);
        } finally {
            oauthProfile = previousProfile;
        }
    });

    await t.test("OAuth registration rejects expired registrations and duplicate identities", async () => {
        const previousProfile = oauthProfile;

        try {
            // Test expired registration
            const address = email("expiredstudent");

            await request("/auth/register", {
                body: registration("expiredstudent")
            });

            const verification = await request("/auth/verify-email", {
                body: {
                    email: address,
                    code: lastMail("verify", address)
                }
            });

            assert.equal(verification.status, 200);

            await prisma.pendingRegistration.update({
                where: { email: address },
                data: { expiresAt: new Date(Date.now() - 1) }
            });

            const state = new URL(verification.data.authorizationUrl)
                .searchParams.get("state");

            oauthProfile = profile("expiredstudent");

            const callback = await request(
                `/auth/42/callback?code=test&state=${state}`,
                { cookie: verification.cookie }
            );

            assert.equal(callback.status, 400);
            assert.equal(await prisma.user.count({
                where: { email: address }
            }), 0);

            // Test duplicate 42 identity
            const conflictEmail = email("conflictstudent");

            await request("/auth/register", {
                body: registration("conflictstudent")
            });

            const conflict = await request("/auth/verify-email", {
                body: {
                    email: conflictEmail,
                    code: lastMail("verify", conflictEmail)
                }
            });

            assert.equal(conflict.status, 200);

            const conflictState = new URL(conflict.data.authorizationUrl)
                .searchParams.get("state");

            oauthProfile = profile("stalestudent");

            const conflictCallback = await request(
                `/auth/42/callback?code=test&state=${conflictState}`,
                { cookie: conflict.cookie }
            );

            assert.equal(conflictCallback.status, 409);

            assert.equal(await prisma.user.count({
                where: { email: conflictEmail }
            }), 0);

            assert.equal(await prisma.pendingRegistration.count({
                where: { email: conflictEmail }
            }), 1);

        } finally {
            oauthProfile = previousProfile;
        }
    });

    await t.test("SMTP failures roll back initial registration and resends", async () => {
        const address = email("resendfailedmail");
        assert.equal((await request("/auth/register", { body: registration("resendfailedmail") })).status, 201);
        failMail = true;
        try {
            assert.equal((await request("/auth/register", { body: registration("failedmail") })).status, 503);
            assert.equal(await prisma.pendingRegistration.count({ where: { email: email("failedmail") } }), 0);
            await prisma.pendingRegistration.update({ where: { email: address }, data: { codeSentAt: new Date(Date.now() - 60001) } });
            const before = await prisma.pendingRegistration.findUnique({ where: { email: address } });
            assert.equal((await request("/auth/resend-code", { body: { email: address } })).status, 503);
            assert.deepEqual(await prisma.pendingRegistration.findUnique({ where: { email: address } }), before);
        } finally { failMail = false; }
    });

    await t.test("login rotates sessions; bearer works for reads and session is required for changes", async () => {
        const user = await create("sessionstudent");
        const anonymous = await request("/auth/42");
        const login = await request("/auth/login", { cookie: anonymous.cookie, body: { email: email("sessionstudent"), password } });
        assert.equal(login.status, 200);
        assert.notEqual(login.cookie, anonymous.cookie);
        assert.equal("passwordHash" in login.data.user, false);
        assert.equal((await request("/auth/me", { cookie: anonymous.cookie })).status, 401);
        await prisma.user.update({ where: { id: user.id }, data: { campus: "Khouribga" } });
        const token = await accessToken(login.cookie);
        assert.deepEqual(require("../src/services/jwt.service.ts").verifyAccessTokenClaims(token), {
            userId: user.id, authVersion: 0, campus: "Khouribga"
        });
        assert.equal((await request("/auth/me", { headers: bearer(token) })).status, 200);
        assert.equal((await request("/auth/me", { headers: { Authorization: `bEaReR ${token}` } })).status, 200);
        const invalidToken = await request("/auth/me", {
            headers: bearer("invalid")
        });

        assert.equal(invalidToken.status, 401);

        assert.equal(
            invalidToken.headers.get("www-authenticate"),
            'Bearer error="invalid_token"'
        );
        const multipleSpaces = await request("/auth/me", {
            headers: { Authorization: `Bearer  ${token}` }
        });
        assert.equal(multipleSpaces.status, 200);
        assert.equal((await request("/auth/token", { method: "POST", headers: bearer(token) })).status, 401);
        assert.equal((await request("/auth/me", { method: "PATCH", body: { displayname: "Changed" }, headers: bearer(token) })).status, 401);
        assert.equal((await request("/auth/me", { method: "PATCH", cookie: login.cookie, body: { points: 100 } })).status, 400);
        const updated = await request("/auth/me", { method: "PATCH", cookie: login.cookie, body: { displayname: "New Name", location: null } });
        assert.equal(updated.status, 200);
        assert.equal(updated.data.user.displayname, "New Name");
        assert.equal((await request("/auth/logout", { method: "POST", cookie: login.cookie })).status, 200);
        assert.equal((await request("/auth/me", { cookie: login.cookie })).status, 401);
    });

    await t.test("password changes revoke every old session and access token", async () => {
        const first = await loginAs("sessionstudent");
        const second = await loginAs("sessionstudent");
        const token = await accessToken(first);
        const nextPassword = "newPassword123!";
        const body = { currentPassword: "wrong", password: nextPassword, confirmpassword: nextPassword };
        assert.equal((await request("/auth/change-password", { cookie: first, body })).status, 401);
        assert.equal((await request("/auth/change-password", { cookie: first, body: { ...body, currentPassword: password } })).status, 200);
        assert.equal((await request("/auth/me", { cookie: second })).status, 401);
        assert.equal((await request("/auth/me", { headers: bearer(token) })).status, 401);
        assert.equal((await request("/auth/login", { body: { email: email("sessionstudent"), password } })).status, 401);
        await loginAs("sessionstudent", nextPassword);
    });

    await t.test("reset tokens are hashed, expire, roll back on SMTP failure and are consumed once", async () => {
        await create("resetstudent");
        const address = email("resetstudent");
        const cookie = await loginAs("resetstudent");
        const token = await accessToken(cookie);
        const before = emails.length;
        assert.equal((await request("/auth/forgot-password", { body: { email: email("missingstudent") } })).status, 200);
        assert.equal(emails.length, before);
        assert.equal((await request("/auth/forgot-password", { body: { email: address } })).status, 200);
        const raw = lastMail("reset", address);
        const reset = await prisma.passwordReset.findFirst({ where: { user: { email: address } } });
        assert.notEqual(reset.tokenHash, raw);
        assert.equal(reset.tokenHash, crypto.createHash("sha256").update(raw).digest("hex"));
        assert.equal((await request("/auth/forgot-password", { body: { email: address } })).status, 200);
        assert.equal(lastMail("reset", address), raw);
        await prisma.passwordReset.update({ where: { id: reset.id }, data: { createdAt: new Date(Date.now() - 60001) } });
        const saved = await prisma.passwordReset.findUnique({ where: { id: reset.id } });
        failMail = true;
        try { assert.equal((await request("/auth/forgot-password", { body: { email: address } })).status, 503); }
        finally { failMail = false; }
        assert.deepEqual(await prisma.passwordReset.findUnique({ where: { id: reset.id } }), saved);
        const body = { token: raw, password: "resetPassword123!", confirmpassword: "resetPassword123!" };
        await prisma.passwordReset.update({ where: { id: reset.id }, data: { expiresAt: new Date(Date.now() - 1) } });
        assert.equal((await request("/auth/reset-password", { body })).status, 400);
        await prisma.passwordReset.update({ where: { id: reset.id }, data: { expiresAt: new Date(Date.now() + 900000) } });
        const results = await Promise.all([1, 2].map(() => request("/auth/reset-password", { body })));
        assert.deepEqual(results.map(r => r.status).sort(), [200, 400]);
        assert.equal((await request("/auth/me", { cookie })).status, 401);
        assert.equal((await request("/auth/me", { headers: bearer(token) })).status, 401);
        await loginAs("resetstudent", body.password);
    });

    await t.test("account deletion revokes authentication, persists failed cleanup and retries only unfinished services", async () => {
        const user = await create("deletestudent");
        const cookie = await loginAs("deletestudent");
        const otherCookie = await loginAs("deletestudent");
        const token = await accessToken(cookie);
        await request("/auth/forgot-password", { body: { email: email("deletestudent") } });
        const resetToken = lastMail("reset", email("deletestudent"));
        const observerUser = await prisma.user.findUnique({ where: { email: email("avatarprofile") } });
        const friendship = await prisma.friendship.create({
            data: { senderId: user.id, receiverId: observerUser.id, status: "ACCEPTED" }
        });
        await prisma.message.create({
            data: { senderId: user.id, friendshipId: friendship.id, content: "Before deletion" }
        });

        assert.equal((await request("/auth/me", {
            method: "DELETE", cookie,
            body: { confirmation: "DELETE", currentPassword: "wrong" }
        })).status, 401);
        assert.equal(await prisma.accountDeletionJob.count({ where: { userId: user.id } }), 0);

        // A missing configuration must not lock out the user.
        const studySecret = process.env.STUDY_DELETION_SECRET;
        delete process.env.STUDY_DELETION_SECRET;
        try {
            assert.equal((await request("/auth/me", {
                method: "DELETE", cookie,
                body: { confirmation: "DELETE", currentPassword: password }
            })).status, 503);
            assert.equal((await request("/auth/me", { cookie })).status, 200);
        } finally {
            process.env.STUDY_DELETION_SECRET = studySecret;
        }

        assert.equal((await request("/auth/me", {
            method: "DELETE", cookie,
            body: { confirmation: "DELETE", currentPassword: password }
        })).status, 202);

        const pending = await prisma.user.findUnique({ where: { id: user.id } });
        assert.equal(pending.status, "DELETION_PENDING");
        assert.ok(pending.authVersion > 0);
        assert.equal(await prisma.passwordReset.count({ where: { userId: user.id } }), 0);
        assert.equal((await request("/auth/me", { cookie: otherCookie })).status, 401);
        assert.equal((await request("/auth/me", { headers: bearer(token) })).status, 401);
        assert.equal((await request("/auth/token", { method: "POST", cookie: otherCookie })).status, 401);
        assert.equal((await request("/auth/login", {
            body: { email: email("deletestudent"), password }
        })).status, 401);

        const mailCount = emails.length;
        assert.equal((await request("/auth/forgot-password", {
            body: { email: email("deletestudent") }
        })).status, 200);
        assert.equal(emails.length, mailCount);
        assert.equal((await request("/auth/reset-password", {
            body: { token: resetToken, password, confirmpassword: password }
        })).status, 400);

        const observer = await loginAs("avatarprofile");
        assert.equal((await request(`/users/${user.id}`, { cookie: observer })).status, 404);
        const batch = await request("/users/batch", { cookie: observer, body: { ids: [user.id] } });
        assert.equal(batch.status, 200);
        assert.deepEqual(batch.data, []);
        const friends = await request("/friends", { cookie: observer });
        assert.equal(friends.status, 200);
        assert.ok(!friends.data.friends.some(entry => entry.friend.id === user.id));
        assert.equal((await request(`/friends/${friendship.id}/messages`, {
            cookie: observer
        })).status, 404);

        const previousProfile = oauthProfile;
        oauthProfile = profile("deletestudent");
        try {
            const start = await request("/auth/42");
            const state = new URL(start.headers.get("location")).searchParams.get("state");
            assert.equal((await request(`/auth/42/callback?code=test&state=${state}`, {
                cookie: start.cookie
            })).status, 403);
        } finally {
            oauthProfile = previousProfile;
        }

        failStudyCleanup = true;
        try {
            await processAccountDeletionJobs();
            const job = await prisma.accountDeletionJob.findUnique({ where: { userId: user.id } });
            assert.equal(job.groupsDone, true);
            assert.equal(job.studyDone, false);
            assert.equal(job.studyLastError, "HTTP 503");
            assert.equal(job.attempts, 1);
            assert.ok(job.nextAttemptAt > new Date());
            assert.equal(groupCleanupCalls.filter(id => id === user.id).length, 1);
            assert.equal(studyCleanupCalls.filter(id => id === user.id).length, 1);
            assert.equal(await prisma.user.count({ where: { id: user.id } }), 1);

            // Not due yet: no repeated network request.
            await processAccountDeletionJobs();
            assert.equal(studyCleanupCalls.filter(id => id === user.id).length, 1);
        } finally {
            failStudyCleanup = false;
        }

        // Simulate the next scheduled minute without a real 60-second wait.
        await prisma.accountDeletionJob.update({
            where: { userId: user.id },
            data: { nextAttemptAt: new Date(0) }
        });
        await processAccountDeletionJobs();

        assert.equal(groupCleanupCalls.filter(id => id === user.id).length, 1);
        assert.equal(studyCleanupCalls.filter(id => id === user.id).length, 2);
        assert.equal(await prisma.user.count({ where: { id: user.id } }), 0);
        assert.equal(await prisma.accountDeletionJob.count({ where: { userId: user.id } }), 0);
        assert.equal(await prisma.friendship.count({ where: { id: friendship.id } }), 0);
        assert.equal(await prisma.message.count({ where: { friendshipId: friendship.id } }), 0);
    });

    await t.test("OAuth state is checked, frontend redirect is configured, and OAuth-only deletion requires recent login", async () => {
        assert.equal((await request("/auth/42/callback?code=test&state=bad")).status, 400);
        const start = await request("/auth/42");
        const state = new URL(start.headers.get("location")).searchParams.get("state");
        const callback = await request(`/auth/42/callback?code=test&state=${state}`, { cookie: start.cookie });
        assert.equal(callback.status, 302);
        assert.equal(callback.headers.get("location"), process.env.FRONTEND_URL);
        const cookie = callback.cookie;
        const user = await prisma.user.findUnique({ where: { email: email("oauthstudent") } });
        assert.equal(user.passwordHash, null);
        assert.equal((await request(`/auth/42/callback?code=test&state=${state}`, { cookie })).status, 400);
        await prisma.$executeRaw`UPDATE "user_sessions" SET "sess" = jsonb_set("sess"::jsonb, '{authenticatedAt}', '0'::jsonb)::json WHERE "sess"->>'userId' = ${String(user.id)}`;
        assert.equal((await request("/auth/me", { method: "DELETE", cookie, body: { confirmation: "DELETE" } })).status, 403);
        const freshStart = await request("/auth/42", { cookie });
        const freshState = new URL(freshStart.headers.get("location")).searchParams.get("state");
        const fresh = await request(`/auth/42/callback?code=test&state=${freshState}`, { cookie: freshStart.cookie || cookie });
        assert.equal(fresh.status, 302);
        assert.equal((await request("/auth/me", { method: "DELETE", cookie: fresh.cookie, body: { confirmation: "DELETE" } })).status, 202);
        await processAccountDeletionJobs();
        assert.equal(await prisma.user.count({ where: { id: user.id } }), 0);
        oauthProfile = { ...profile("outsider"), email: "outsider@example.com" };
        const outsider = await request("/auth/42");
        const outsiderState = new URL(outsider.headers.get("location")).searchParams.get("state");
        assert.equal((await request(`/auth/42/callback?code=test&state=${outsiderState}`, { cookie: outsider.cookie })).status, 403);
    });

    await t.test("verification rate limit persists per normalized email across different IPs", async () => {
        const address = email("ratelimited");
        for (let attempt = 0; attempt < 10; attempt++) {
            assert.equal((await request("/auth/verify-email", { body: { email: attempt % 2 ? address.toUpperCase() : address, code: "123456" } })).status, 404);
        }
        const blocked = await request("/auth/verify-email", { body: { email: address, code: "123456" } });
        assert.equal(blocked.status, 429);
        assert.ok(blocked.data.retryAfter > 0);
        assert.equal(await prisma.authRateLimit.count({ where: { key: crypto.createHash("sha256").update(`verify:${address}`).digest("hex") } }), 1);
    });
    await t.test("receiver can accept a friend request", async () => {
        const sender = await create("acceptsender");
        const receiver = await create("acceptreceiver");

        const senderCookie = await loginAs("acceptsender");
        const receiverCookie = await loginAs("acceptreceiver");

        const created = await request("/friends/requests", {
            cookie: senderCookie,
            body: { receiverId: receiver.id }
        });

        assert.equal(created.status, 201);

        const friendshipId = created.data.friendship.id;

        const accepted = await request(
            `/friends/requests/${friendshipId}/accept`,
            {
                method: "PATCH",
                cookie: receiverCookie
            }
        );

        assert.equal(accepted.status, 200);
        assert.equal(accepted.data.friendship.id, friendshipId);
        assert.equal(accepted.data.friendship.senderId, sender.id);
        assert.equal(accepted.data.friendship.receiverId, receiver.id);
        assert.equal(accepted.data.friendship.status, "ACCEPTED");
    });

    await t.test("only the receiver can accept a pending friend request", async () => {
        const sender = await create("securesender");
        const receiver = await create("securereceiver");
        await create("outsider");

        const senderCookie = await loginAs("securesender");
        const receiverCookie = await loginAs("securereceiver");
        const outsiderCookie = await loginAs("outsider");

        const created = await request("/friends/requests", {
            cookie: senderCookie,
            body: { receiverId: receiver.id }
        });

        assert.equal(created.status, 201);

        const id = created.data.friendship.id;
        const endpoint = `/friends/requests/${id}/accept`;

        // Unauthenticated user
        assert.equal((await request(endpoint, {
            method: "PATCH"
        })).status, 401);

        // Sender
        assert.equal((await request(endpoint, {
            method: "PATCH",
            cookie: senderCookie
        })).status, 404);

        // Unrelated user
        assert.equal((await request(endpoint, {
            method: "PATCH",
            cookie: outsiderCookie
        })).status, 404);

        // Invalid friendship ID
        assert.equal((await request("/friends/requests/abc/accept", {
            method: "PATCH",
            cookie: receiverCookie
        })).status, 400);

        // Receiver
        assert.equal((await request(endpoint, {
            method: "PATCH",
            cookie: receiverCookie
        })).status, 200);

        // Already accepted
        assert.equal((await request(endpoint, {
            method: "PATCH",
            cookie: receiverCookie
        })).status, 404);
    });

    await t.test("only the receiver can decline a pending friend request", async () => {
        const sender = await create("declinesender");
        const receiver = await create("declinereceiver");
        await create("declineoutsider");

        const senderCookie = await loginAs("declinesender");
        const receiverCookie = await loginAs("declinereceiver");
        const outsiderCookie = await loginAs("declineoutsider");

        const created = await request("/friends/requests", {
            cookie: senderCookie,
            body: { receiverId: receiver.id }
        });

        assert.equal(created.status, 201);

        const id = created.data.friendship.id;
        const endpoint = `/friends/requests/${id}/decline`;

        // Unauthenticated user
        assert.equal((await request(endpoint, {
            method: "DELETE"
        })).status, 401);

        // Sender
        assert.equal((await request(endpoint, {
            method: "DELETE",
            cookie: senderCookie
        })).status, 404);

        // Unrelated user
        assert.equal((await request(endpoint, {
            method: "DELETE",
            cookie: outsiderCookie
        })).status, 404);

        // Invalid ID
        assert.equal((await request("/friends/requests/abc/decline", {
            method: "DELETE",
            cookie: receiverCookie
        })).status, 400);

        // Receiver declines
        assert.equal((await request(endpoint, {
            method: "DELETE",
            cookie: receiverCookie
        })).status, 204);

        // Verify deletion in database
        assert.equal(await prisma.friendship.findUnique({
            where: { id }
        }), null);

        // Already deleted
        assert.equal((await request(endpoint, {
            method: "DELETE",
            cookie: receiverCookie
        })).status, 404);

        // Send another request after decline
        assert.equal((await request("/friends/requests", {
            cookie: senderCookie,
            body: { receiverId: receiver.id }
        })).status, 201);
    });

    await t.test("only the sender can cancel a pending friend request", async () => {
        const sender = await create("cancelsender");
        const receiver = await create("cancelreceiver");
        await create("canceloutsider");

        const senderCookie = await loginAs("cancelsender");
        const receiverCookie = await loginAs("cancelreceiver");
        const outsiderCookie = await loginAs("canceloutsider");

        const created = await request("/friends/requests", {
            cookie: senderCookie,
            body: { receiverId: receiver.id }
        });

        assert.equal(created.status, 201);

        const id = created.data.friendship.id;
        const endpoint = `/friends/requests/${id}/cancel`;

        // Unauthenticated user
        assert.equal((await request(endpoint, {
            method: "DELETE"
        })).status, 401);

        // Receiver
        assert.equal((await request(endpoint, {
            method: "DELETE",
            cookie: receiverCookie
        })).status, 404);

        // Unrelated user
        assert.equal((await request(endpoint, {
            method: "DELETE",
            cookie: outsiderCookie
        })).status, 404);

        // Invalid ID
        assert.equal((await request("/friends/requests/abc/cancel", {
            method: "DELETE",
            cookie: senderCookie
        })).status, 400);

        // Sender cancels
        assert.equal((await request(endpoint, {
            method: "DELETE",
            cookie: senderCookie
        })).status, 204);

        // Verify deletion
        assert.equal(await prisma.friendship.findUnique({
            where: { id }
        }), null);

        // Already deleted
        assert.equal((await request(endpoint, {
            method: "DELETE",
            cookie: senderCookie
        })).status, 404);

        // Create another request
        const second = await request("/friends/requests", {
            cookie: senderCookie,
            body: { receiverId: receiver.id }
        });

        assert.equal(second.status, 201);

        const secondId = second.data.friendship.id;

        // Accept the request
        assert.equal((await request(`/friends/requests/${secondId}/accept`, {
            method: "PATCH",
            cookie: receiverCookie
        })).status, 200);

        // Cannot cancel an accepted friendship
        assert.equal((await request(`/friends/requests/${secondId}/cancel`, {
            method: "DELETE",
            cookie: senderCookie
        })).status, 404);
    });

    await t.test("only friends can remove an accepted friendship", async () => {
        const sender = await create("removesender");
        const receiver = await create("removereceiver");
        await create("removeoutsider");

        const senderCookie = await loginAs("removesender");
        const receiverCookie = await loginAs("removereceiver");
        const outsiderCookie = await loginAs("removeoutsider");

        const created = await request("/friends/requests", {
            cookie: senderCookie,
            body: { receiverId: receiver.id }
        });

        assert.equal(created.status, 201);

        const id = created.data.friendship.id;
        const endpoint = `/friends/${id}`;

        // Unauthenticated user
        assert.equal((await request(endpoint, {
            method: "DELETE"
        })).status, 401);

        // Cannot remove a pending friendship
        assert.equal((await request(endpoint, {
            method: "DELETE",
            cookie: senderCookie
        })).status, 404);

        // Accept the request
        assert.equal((await request(`/friends/requests/${id}/accept`, {
            method: "PATCH",
            cookie: receiverCookie
        })).status, 200);

        // Unrelated user
        assert.equal((await request(endpoint, {
            method: "DELETE",
            cookie: outsiderCookie
        })).status, 404);

        // Sender removes friendship
        assert.equal((await request(endpoint, {
            method: "DELETE",
            cookie: senderCookie
        })).status, 204);

        // Verify deletion
        assert.equal(await prisma.friendship.findUnique({
            where: { id }
        }), null);

        // Create another friendship
        const second = await request("/friends/requests", {
            cookie: senderCookie,
            body: { receiverId: receiver.id }
        });

        assert.equal(second.status, 201);

        const secondId = second.data.friendship.id;

        assert.equal((await request(`/friends/requests/${secondId}/accept`, {
            method: "PATCH",
            cookie: receiverCookie
        })).status, 200);

        // Receiver can also remove friendship
        assert.equal((await request(`/friends/${secondId}`, {
            method: "DELETE",
            cookie: receiverCookie
        })).status, 204);
    });

    await t.test("users can list only their accepted friends", async () => {
        const user = await create("listuser");
        const first = await create("listfirst");
        const second = await create("listsecond");
        const pending = await create("listpending");
        const outsider = await create("listoutsider");

        const cookie = await loginAs("listuser");

        const friendship1 = await prisma.friendship.create({
            data: {
                senderId: user.id,
                receiverId: first.id,
                status: "ACCEPTED"
            }
        });

        const friendship2 = await prisma.friendship.create({
            data: {
                senderId: second.id,
                receiverId: user.id,
                status: "ACCEPTED"
            }
        });

        await prisma.friendship.create({
            data: {
                senderId: user.id,
                receiverId: pending.id
            }
        });

        await prisma.friendship.create({
            data: {
                senderId: outsider.id,
                receiverId: pending.id,
                status: "ACCEPTED"
            }
        });

        // Unauthenticated user
        assert.equal((await request("/friends")).status, 401);

        // Authenticated user
        const response = await request("/friends", { cookie });

        assert.equal(response.status, 200);
        assert.equal(response.data.friends.length, 2);

        assert.deepEqual(
            response.data.friends.sort(
                (a, b) => a.friendshipId - b.friendshipId
            ),
            [
                {
                    friendshipId: friendship1.id,
                    friend: {
                        id: first.id,
                        username: first.username,
                        avatarUrl: first.avatarUrl,
                        online: false
                    }
                },
                {
                    friendshipId: friendship2.id,
                    friend: {
                        id: second.id,
                        username: second.username,
                        avatarUrl: second.avatarUrl,
                        online: false
                    }
                }
            ]
        );
    });

    await t.test("users can list their incoming and outgoing pending requests", async () => {
        const user = await create("pendinguser");
        const sender = await create("pendingsender");
        const receiver = await create("pendingreceiver");
        const friend = await create("pendingfriend");

        const cookie = await loginAs("pendinguser");

        const incoming = await prisma.friendship.create({
            data: {
                senderId: sender.id,
                receiverId: user.id
            }
        });

        const outgoing = await prisma.friendship.create({
            data: {
                senderId: user.id,
                receiverId: receiver.id
            }
        });

        // Accepted friendship
        await prisma.friendship.create({
            data: {
                senderId: user.id,
                receiverId: friend.id,
                status: "ACCEPTED"
            }
        });

        // Unrelated pending request
        await prisma.friendship.create({
            data: {
                senderId: sender.id,
                receiverId: receiver.id
            }
        });

        // Unauthenticated user
        assert.equal(
            (await request("/friends/requests")).status,
            401
        );

        const response = await request("/friends/requests", { cookie });

        assert.equal(response.status, 200);

        assert.deepEqual(response.data, {
            incoming: [
                {
                    id: incoming.id,
                    createdAt: incoming.createdAt.toISOString(),
                    sender: {
                        id: sender.id,
                        username: sender.username,
                        avatarUrl: sender.avatarUrl
                    }
                }
            ],
            outgoing: [
                {
                    id: outgoing.id,
                    createdAt: outgoing.createdAt.toISOString(),
                    receiver: {
                        id: receiver.id,
                        username: receiver.username,
                        avatarUrl: receiver.avatarUrl
                    }
                }
            ]
        });
    });

    await t.test("authenticated users can search for other users", async () => {
        await create("searchstudent");
        const first = await create("searchhamza");
        const second = await create("searchyoussef");

        await prisma.user.update({
            where: { id: second.id },
            data: { displayname: "Hamza Student" }
        });

        const cookie = await loginAs("searchstudent");

        // Unauthenticated search
        assert.equal((await request("/users/search?q=hamza")).status, 401);

        // Invalid query
        assert.equal((await request("/users/search?q=h", {
            cookie
        })).status, 400);

        // Search by username and displayname, case-insensitive
        const response = await request("/users/search?q=HAMZA", {
            cookie
        });

        assert.equal(response.status, 200);

        assert.deepEqual(response.data.users, [
            {
                id: first.id,
                username: first.username,
                displayname: first.displayname,
                avatarUrl: first.avatarUrl
            },
            {
                id: second.id,
                username: second.username,
                displayname: "Hamza Student",
                avatarUrl: second.avatarUrl
            }
        ]);

        // User cannot find himself
        const self = await request("/users/search?q=searchstudent", {
            cookie
        });

        assert.equal(self.status, 200);
        assert.deepEqual(self.data.users, []);

        // No matching users
        const empty = await request("/users/search?q=nonexistentxyz", {
            cookie
        });

        assert.equal(empty.status, 200);
        assert.deepEqual(empty.data.users, []);
    });

    await t.test("authenticated users can view public profiles", async () => {
        await create("profileviewer");
        const user = await create("profiletarget");

        const cookie = await loginAs("profileviewer");
        const endpoint = `/users/${user.id}`;

        // Unauthenticated user
        assert.equal((await request(endpoint)).status, 401);

        // Invalid ID
        assert.equal((await request("/users/abc", {
            cookie
        })).status, 400);

        // Nonexistent user
        assert.equal((await request("/users/2147483647", {
            cookie
        })).status, 404);

        // Valid public profile
        const response = await request(endpoint, { cookie });

        assert.equal(response.status, 200);

        assert.deepEqual(response.data.user, {
            id: user.id,
            username: user.username,
            displayname: user.displayname,
            avatarUrl: user.avatarUrl,
            campus: user.campus,
            location: user.location,
            points: user.points
        });
    });

    await t.test("only accepted friends can send private messages", async () => {
        const sender = await create("messagesender");
        const receiver = await create("messagereceiver");
        await create("messageoutsider");

        const senderCookie = await loginAs("messagesender");
        const receiverCookie = await loginAs("messagereceiver");
        const outsiderCookie = await loginAs("messageoutsider");

        const friendship = await prisma.friendship.create({
            data: {
                senderId: sender.id,
                receiverId: receiver.id
            }
        });

        const endpoint = `/friends/${friendship.id}/messages`;

        // Unauthenticated user
        assert.equal((await request(endpoint, {
            body: { content: "Salam" }
        })).status, 401);

        // Pending friendship
        assert.equal((await request(endpoint, {
            cookie: senderCookie,
            body: { content: "Salam" }
        })).status, 404);

        // Accept friendship
        await prisma.friendship.update({
            where: { id: friendship.id },
            data: { status: "ACCEPTED" }
        });

        // Unrelated user
        assert.equal((await request(endpoint, {
            cookie: outsiderCookie,
            body: { content: "Salam" }
        })).status, 404);

        // Invalid messages
        for (const content of ["", "   ", "a".repeat(2001), 123]) {
            assert.equal((await request(endpoint, {
                cookie: senderCookie,
                body: { content }
            })).status, 400);
        }

        // Sender sends a message
        const first = await request(endpoint, {
            cookie: senderCookie,
            body: { content: "  Salam  " }
        });

        assert.equal(first.status, 201);
        assert.equal(first.data.message.senderId, sender.id);
        assert.equal(first.data.message.friendshipId, friendship.id);
        assert.equal(first.data.message.content, "Salam");

        // Receiver replies
        const second = await request(endpoint, {
            cookie: receiverCookie,
            body: { content: "Labas?" }
        });

        assert.equal(second.status, 201);
        assert.equal(second.data.message.senderId, receiver.id);

        // Verify messages in database
        assert.equal(await prisma.message.count({
            where: { friendshipId: friendship.id }
        }), 2);
    });

    await t.test("only accepted friends can read their conversation history", async () => {
        const sender = await create("historysender");
        const receiver = await create("historyreceiver");
        await create("historyoutsider");

        const senderCookie = await loginAs("historysender");
        const receiverCookie = await loginAs("historyreceiver");
        const outsiderCookie = await loginAs("historyoutsider");

        const friendship = await prisma.friendship.create({
            data: {
                senderId: sender.id,
                receiverId: receiver.id
            }
        });

        const endpoint = `/friends/${friendship.id}/messages`;

        // Unauthenticated user
        assert.equal((await request(endpoint)).status, 401);

        // Pending friendship
        assert.equal((await request(endpoint, {
            cookie: senderCookie
        })).status, 404);

        // Accept friendship
        await prisma.friendship.update({
            where: { id: friendship.id },
            data: { status: "ACCEPTED" }
        });

        // Unrelated user
        assert.equal((await request(endpoint, {
            cookie: outsiderCookie
        })).status, 404);

        // Empty conversation
        const empty = await request(endpoint, {
            cookie: senderCookie
        });

        assert.equal(empty.status, 200);
        assert.deepEqual(empty.data.messages, []);

        // Create 55 messages
        for (let i = 1; i <= 55; i++) {
            await prisma.message.create({
                data: {
                    friendshipId: friendship.id,
                    senderId: i % 2 === 0 ? sender.id : receiver.id,
                    content: `Message ${i}`
                }
            });
        }

        // Sender reads conversation
        const first = await request(endpoint, {
            cookie: senderCookie
        });

        assert.equal(first.status, 200);
        assert.equal(first.data.messages.length, 50);

        // Verify order
        assert.equal(first.data.messages[0].content, "Message 55");
        assert.equal(first.data.messages[49].content, "Message 6");

        // Receiver reads the same conversation
        const second = await request(endpoint, {
            cookie: receiverCookie
        });

        assert.equal(second.status, 200);
        assert.deepEqual(second.data.messages, first.data.messages);

        // Get older messages
        const oldestId = first.data.messages[49].id;

        const older = await request(
            `${endpoint}?before=${oldestId}`,
            { cookie: senderCookie }
        );

        assert.equal(older.status, 200);
        assert.equal(older.data.messages.length, 5);
        assert.equal(older.data.messages[0].content, "Message 5");
        assert.equal(older.data.messages[4].content, "Message 1");

        // No more messages
        const lastId = older.data.messages[4].id;

        const emptyPage = await request(
            `${endpoint}?before=${lastId}`,
            { cookie: senderCookie }
        );

        assert.equal(emptyPage.status, 200);
        assert.deepEqual(emptyPage.data.messages, []);

        // Invalid pagination cursor
        for (const before of ["abc", "0", "-1", "1.5", "2147483648"]) {
            assert.equal((await request(
                `${endpoint}?before=${before}`,
                { cookie: senderCookie }
            )).status, 400);
        }
    });

    await t.test("socket connections require a valid session and allowed origin", async () => {
        const user = await create("socketuser");
        const cookie = await loginAs("socketuser");

        async function connect(cookie, origin = "http://localhost:5173") {
            const socket = connectSocket(base, {
                transports: ["websocket"],
                autoConnect: false,
                reconnection: false,
                timeout: 3000,
                extraHeaders: {
                    Origin: origin,
                    ...(cookie ? { Cookie: cookie } : {})
                }
            });

            let timer;

            try {
                return await new Promise((resolve, reject) => {
                    timer = setTimeout(() => {
                        reject(new Error("Socket test timed out"));
                    }, 5000);

                    socket.once("connect", () => resolve("connected"));

                    socket.once("connect_error", error => {
                        resolve(error.message);
                    });

                    socket.connect();
                });
            } finally {
                clearTimeout(timer);
                socket.disconnect();
            }
        }

        // Valid session
        assert.equal(await connect(cookie), "connected");

        // No session
        assert.equal(await connect(), "Not authenticated");

        // Invalid origin
        assert.equal(
            await connect(cookie, "https://evil.example"),
            "websocket error"
        );

        // Revoke the session
        await prisma.user.update({
            where: { id: user.id },
            data: {
                authVersion: { increment: 1 }
            }
        });

        assert.equal(await connect(cookie), "Session revoked");
    });

    await t.test("private messages are delivered in real time", async t => {
        const { once } = require("node:events");

        const sender = await create("livesender");
        const receiver = await create("livereceiver");

        const senderCookie = await loginAs("livesender");
        const receiverCookie = await loginAs("livereceiver");

        const friendship = await prisma.friendship.create({
            data: {
                senderId: sender.id,
                receiverId: receiver.id,
                status: "ACCEPTED"
            }
        });

        const socket = connectSocket(base, {
            transports: ["websocket"],
            extraHeaders: {
                Cookie: receiverCookie
            },
            autoConnect: false,
            reconnection: false
        });

        t.after(() => socket.disconnect());

        const connected = once(socket, "connect", {
            signal: AbortSignal.timeout(5000)
        });

        socket.connect();
        await connected;

        const received = once(socket, "message:new", {
            signal: AbortSignal.timeout(5000)
        });

        const [response, [message]] = await Promise.all([
            request(`/friends/${friendship.id}/messages`, {
                method: "POST",
                cookie: senderCookie,
                body: {
                    content: "Hello from Socket.IO"
                }
            }),
            received
        ]);

        assert.equal(response.status, 201);
        assert.equal(message.id, response.data.message.id);
        assert.equal(message.senderId, sender.id);
        assert.equal(message.content, "Hello from Socket.IO");

        await request("/auth/logout", {
            method: "POST",
            cookie: receiverCookie
        });

        const disconnected = once(socket, "disconnect", {
            signal: AbortSignal.timeout(5000)
        });

        const [second] = await Promise.all([
            request(`/friends/${friendship.id}/messages`, {
                method: "POST",
                cookie: senderCookie,
                body: { content: "Second message" }
            }),
            disconnected
        ]);

        assert.equal(second.status, 201);
        assert.equal(socket.connected, false);
    });

    await t.test("friends can see online and offline status", async t => {
        const { once } = require("node:events");

        const user = await create("presenceuser");
        const friend = await create("presencefriend");

        const userCookie = await loginAs("presenceuser");
        const friendCookie = await loginAs("presencefriend");

        await prisma.friendship.create({
            data: {
                senderId: user.id,
                receiverId: friend.id,
                status: "ACCEPTED"
            }
        });

        async function connect(cookie) {
            const socket = connectSocket(base, {
                transports: ["websocket"],
                extraHeaders: { Cookie: cookie },
                autoConnect: false,
                reconnection: false
            });

            t.after(() => socket.disconnect());

            const connected = once(socket, "connect", {
                signal: AbortSignal.timeout(5000)
            });

            socket.connect();
            await connected;

            return socket;
        }

        async function checkStatus(expected) {
            const response = await request("/friends", {
                cookie: userCookie
            });

            assert.equal(response.status, 200);
            assert.equal(
                response.data.friends[0].friend.online,
                expected
            );
        }

        const observer = await connect(userCookie);

        await checkStatus(false);

        // Friend connects.
        const onlineEvent = once(observer, "presence:changed", {
            signal: AbortSignal.timeout(5000)
        });

        const friendSocket = await connect(friendCookie);

        const [event] = await onlineEvent;

        assert.equal(event.userId, friend.id);

        await checkStatus(true);

        // Friend disconnects.
        const offlineEvent = once(observer, "presence:changed", {
            signal: AbortSignal.timeout(5000)
        });

        friendSocket.disconnect();

        await offlineEvent;

        await checkStatus(false);
    });
});
