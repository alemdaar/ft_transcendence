import test from "node:test";
import assert from "node:assert/strict";
import { createReadCache, clearUserReads, groupReads, progressReads, activityReads } from "../services/readCache.js";
import { limitSearch, matchKeywords, maxGroupSearchLength } from "../utils/search.js";
import { pollSession, pollDelay } from "../utils/sessionPolling.js";
import { createServer } from "vite";

test("search limits pasted text, rapid typing, whitespace and direct links", () => {
  assert.equal(limitSearch("   \n \t  "), "");
  assert.equal(limitSearch(" test    text "), "test text ");
  assert.equal(limitSearch("a".repeat(200)).length, 80);
  assert.equal(limitSearch("a".repeat(200), maxGroupSearchLength).length, 30);
  const sentence = "واحد جوج ثلاثة ربعة خمسة ستة سبعة";
  const typed = [...sentence].reduce((value, char) => limitSearch(value + char), "");
  assert.equal(typed.trim(), "واحد جوج ثلاثة ربعة خمسة ستة");
  assert.equal(limitSearch(sentence), typed);
  assert.equal(limitSearch("a".repeat(79) + "😀").length, 79);
});

test("local keyword matching respects Arabic, accents and programming terms", () => {
  assert.equal(matchKeywords("exam mathematique")("Analyse mathématique\nStudy for the exam"), true);
  assert.equal(matchKeywords("جبر مراجعة")("مُراجعة في الجَبْر"), true);
  assert.equal(matchKeywords("C++")("C# basics"), false);
  assert.equal(matchKeywords("CSS React")("react workshop"), false);
  assert.equal(matchKeywords("")("all results"), true);
});

test("concurrent readers share one call and abort independently", async () => {
  const cache = createReadCache(5000);
  const first = new AbortController();
  let count = 0;
  const load = async signal => {
    count++;
    assert.equal(signal.aborted, false);
    return "page";
  };
  const one = cache.read("mine", first.signal, load);
  const two = cache.read("mine", undefined, load);
  first.abort();
  await assert.rejects(one, { name: "AbortError" });
  assert.equal(await two, "page");
  assert.equal(await cache.read("mine", undefined, load), "page");
  assert.equal(count, 1);
});

test("unused requests are skipped and errors never poison the next attempt", async () => {
  const cache = createReadCache(5000);
  const controller = new AbortController();
  const pending = cache.read("mine", controller.signal, () => assert.fail("unmounted before dispatch"));
  controller.abort();
  await assert.rejects(pending, { name: "AbortError" });
  await assert.rejects(cache.read("mine", undefined, async () => { throw new Error("offline"); }), /offline/);
  assert.equal(await cache.read("mine", undefined, () => "second"), "second");
});

test("cache expiration, bounded capacity and sign-out clear user data", async t => {
  let now = 1;
  t.mock.method(Date, "now", () => now);
  const cache = createReadCache(10, 1);
  await cache.read("a", undefined, () => 1);
  now += 11;
  assert.equal(await cache.read("a", undefined, () => 2), 2);
  await cache.read("b", undefined, () => 3);
  assert.equal(await cache.read("a", undefined, () => 4), 4);
  const stores = [groupReads, activityReads, progressReads];
  for (const store of stores) await store.read("user", undefined, () => "old");
  clearUserReads();
  for (const store of stores) assert.equal(await store.read("user", undefined, () => "new"), "new");
  clearUserReads();
});

test("a stale read finishing after a mutation cannot replace a newer result", async () => {
  const cache = createReadCache(5000);
  const deferred = Promise.withResolvers();
  const stale = cache.read("mine", undefined, () => deferred.promise);
  cache.clear();
  await cache.read("mine", undefined, () => "new");
  deferred.resolve("old");
  await stale;
  assert.equal(await cache.read("mine", undefined, () => assert.fail("cache missed")), "new");
});

test("session polling slows on inactivity and failures, resets on changes", () => {
  assert.deepEqual([0, 2, 4, 100].map(n => pollDelay(n, 0)), [5000, 10000, 20000, 20000]);
  assert.deepEqual([1, 2, 3, 4, 5].map(n => pollDelay(0, n)), [10000, 20000, 40000, 60000, 60000]);
});

test("group pages share reads, bound parallel role requests and refresh after a write", async t => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom" });
  t.after(() => vite.close());
  const { getGroups, joinGroup } = await vite.ssrLoadModule("/services/groups.js");
  const { readGroupRole } = await vite.ssrLoadModule("/services/groupPeople.js");
  let listCalls = 0;
  let active = 0;
  let peak = 0;
  let lookups = 0;
  const response = data => new Response(JSON.stringify(data));
  t.mock.method(globalThis, "fetch", async path => {
    if (path === "/auth/token") return response({ accessToken: "fixture", expiresIn: 120 });
    if (path === "/api/groups?scope=mine&page=1") {
      listCalls++;
      return response({ data: [], pagination: { totalPages: 0 } });
    }
    if (path.endsWith("/members")) {
      lookups++;
      peak = Math.max(peak, ++active);
      await new Promise(resolve => setImmediate(resolve));
      active--;
      return response({ data: [{ id: 3, userID: 7, role: "MEMBER" }] });
    }
    if (path === "/api/groups/2/join") return response({ message: "Joined" });
    assert.fail("Unexpected fetch " + path);
  });
  for (const search of ["x", "\u200b", "   ", "مَ", "😀", "a".repeat(31), "a b c d e f g"]) {
    await assert.rejects(getGroups({ scope: "discover", search }), /Search with/);
  }
  const mine = () => getGroups({ scope: "mine" });
  await Promise.all([mine(), mine(), mine()]);
  await mine();
  assert.equal(listCalls, 1);
  const roles = await Promise.all([1, 2, 3, 4, 5, 6, 1].map(id => readGroupRole(id, 7)));
  assert.deepEqual(roles, Array(7).fill("MEMBER"));
  assert.equal(lookups, 6);
  assert.equal(peak, 3);
  await joinGroup(2);
  await mine();
  assert.equal(listCalls, 2);
});

test("group cards, details and requests share reads without freezing editable roles", async t => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom" });
  t.after(() => vite.close());
  const { readGroupRole, readGroupMembers, readGroupJoinRequests, changeGroupMemberRole } =
    await vite.ssrLoadModule("/services/groupPeople.js");
  const { clearUserReads } = await vite.ssrLoadModule("/services/readCache.js");
  let now = Date.now();
  t.mock.method(Date, "now", () => now);
  let role = "ADMIN";
  const reads = [];
  t.mock.method(globalThis, "fetch", async (path, options) => {
    if (path === "/auth/token") return Response.json({ accessToken: "fixture", expiresIn: 120 });
    if (options.method === "PATCH") return Response.json({ message: "Updated" });
    reads.push(path);
    if (path.endsWith("/join-request")) return Response.json({ data: [] });
    return Response.json({ data: [
      { id: 70, userID: 3, role: "OWNER" },
      { id: 3, userID: 7, role },
    ] });
  });
  const owner = () => readGroupRole(5, 3);
  const member = () => readGroupRole(5, 7);
  const [first, second, directory] = await Promise.all([owner(), member(), readGroupMembers(5)]);
  assert.deepEqual([first, second, directory.data.length], ["OWNER", "ADMIN", 2]);
  assert.deepEqual(reads, ["/api/groups/5/members"]);
  await readGroupJoinRequests(5);
  await readGroupJoinRequests(5);
  await readGroupJoinRequests(5, undefined, true);
  assert.equal(reads.length, 3);
  now += 21_000;
  role = "MEMBER";
  assert.equal(await owner(), "OWNER");
  assert.equal(reads.length, 3);
  assert.equal(await member(), "MEMBER");
  assert.equal(reads.length, 4);
  await changeGroupMemberRole(6, 3, "ADMIN");
  assert.equal(await member(), "MEMBER");
  assert.equal(reads.length, 4);
  await changeGroupMemberRole(5, 3, "ADMIN");
  role = "ADMIN";
  assert.equal(await member(), "ADMIN");
  assert.equal(await owner(), "OWNER");
  assert.equal(reads.length, 5);
  clearUserReads();
  await owner();
  assert.equal(reads.length, 6);
  now += 300_001;
  await owner();
  assert.equal(reads.length, 7);
});

test("friend searches and messages reject invalid input without network traffic", async t => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom" });
  t.after(() => vite.close());
  const { searchUsers } = await vite.ssrLoadModule("/services/profile.js");
  const { sendFriendMessage, sendFriendRequest } = await vite.ssrLoadModule("/services/friends.js");
  const paths = [];
  t.mock.method(globalThis, "fetch", async (path, options) => {
    paths.push(path);
    assert.equal(options.credentials, "include");
    return new Response(JSON.stringify({ users: [] }));
  });
  for (const message of ["   ", "\t\n", "\u2800\u200B", "\u2060 \u200F", "a".repeat(2001)]) {
    await assert.rejects(sendFriendMessage(1, message), /Write a message/);
  }
  await assert.rejects(sendFriendRequest(-1), /Invalid user/);
  for (const query of ["   ", "a", "a\u200b", "سَ", "👩‍💻", "a".repeat(81), "a b c d e f g"]) {
    await assert.rejects(searchUsers(query), /valid search/);
  }
  await searchUsers("  C++  ");
  await searchUsers("  Study   partner  ");
  assert.deepEqual(paths, ["/api/users/search?q=C%2B%2B", "/api/users/search?q=Study+partner"]);
});

test("polling pauses offscreen, never overlaps, and stops on a closed session", async t => {
  const originalDocument = globalThis.document;
  const originalWindow = globalThis.window;
  globalThis.document = Object.assign(new EventTarget(), { hidden: true });
  globalThis.window = new EventTarget();
  t.after(() => {
    globalThis.document = originalDocument;
    globalThis.window = originalWindow;
  });
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  let calls = 0;
  let stopped = false;
  const deferred = Promise.withResolvers();
  const stop = pollSession(async () => {
    calls++;
    if (calls === 1) return deferred.promise;
    throw Object.assign(new Error("closed"), { status: 409 });
  }, (_, terminal) => { stopped = terminal; }, true);
  t.mock.timers.tick(60_000);
  assert.equal(calls, 0);
  document.hidden = false;
  document.dispatchEvent(new Event("visibilitychange"));
  t.mock.timers.tick(1);
  window.dispatchEvent(new Event("online"));
  t.mock.timers.tick(60_000);
  assert.equal(calls, 1);
  deferred.resolve(true);
  await new Promise(resolve => setImmediate(resolve));
  t.mock.timers.tick(5000);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(stopped, true);
  window.dispatchEvent(new Event("online"));
  t.mock.timers.tick(120_000);
  assert.equal(calls, 2);
  stop();
});
