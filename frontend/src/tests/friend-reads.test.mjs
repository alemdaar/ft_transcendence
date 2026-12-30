import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { clearUserReads } from "../services/readCache.js";
import {
  getFriendLists, getFriends, getFriendMessages, getProfileFriendLists, watchFriendChanges,
  sendFriendRequest, acceptFriendRequest, cancelFriendRequest, declineFriendRequest, removeFriend,
} from "../services/friends.js";

function trackLists(t) {
  const counts = { friends: 0, pending: 0, messages: 0 };
  t.after(clearUserReads);
  t.mock.method(globalThis, "fetch", async (url, { method, credentials }) => {
    assert.equal(credentials, "include");
    if (method === "DELETE") return new Response(null, { status: 204 });
    if (method !== "GET") return Response.json({ friendship: { id: 5 } });
    if (url === "/api/friends") {
      counts.friends++;
      return Response.json({ friends: [{ friendshipId: 5, friend: { id: 12 } }] });
    }
    if (url === "/api/friends/requests") {
      counts.pending++;
      return Response.json({ incoming: [], outgoing: [] });
    }
    if (url === "/api/friends/5/messages") {
      counts.messages++;
      return Response.json({ messages: [] });
    }
    assert.fail(url);
  });
  return counts;
}

test("friends, chat and profile share lists until expiry or sign-out, never chat history", async t => {
  let now = 1000;
  t.mock.method(Date, "now", () => now);
  const counts = trackLists(t);
  const [lists, chat] = await Promise.all([getFriendLists(), getFriends()]);
  assert.equal(lists.friends, chat);
  await getFriendMessages(5);
  await getFriendLists();
  await getFriendMessages(5);
  assert.deepEqual(counts, { friends: 1, pending: 1, messages: 2 });
  now += 20_001;
  await getFriendLists();
  assert.equal(counts.friends, 2);
  clearUserReads();
  await getFriendLists();
  assert.deepEqual(counts, { friends: 3, pending: 3, messages: 2 });
});

test("only non-friend profiles need a pending request lookup", async t => {
  const counts = trackLists(t);
  const { friends } = await getProfileFriendLists(12);
  assert.equal(friends[0].friend.id, 12);
  assert.equal(counts.pending, 0);
  await getProfileFriendLists(13);
  assert.deepEqual(counts, { friends: 1, pending: 1, messages: 0 });
});

test("friend mutations expire the affected lists", async t => {
  const counts = trackLists(t);
  await getFriendLists();
  for (const action of [sendFriendRequest, cancelFriendRequest, declineFriendRequest]) {
    await action(5);
    await getFriendLists();
  }
  assert.deepEqual(counts, { friends: 1, pending: 4, messages: 0 });
  await acceptFriendRequest(5);
  await getFriendLists();
  await removeFriend(5);
  await getFriendLists();
  assert.deepEqual(counts, { friends: 3, pending: 5, messages: 0 });
});

test("socket events expire lists even outside Friends without extra background reads", async t => {
  const counts = trackLists(t);
  const socket = new EventEmitter();
  const cleanup = watchFriendChanges(socket);
  await getFriendLists();
  socket.emit("connect");
  await getFriendLists();
  socket.emit("presence:changed");
  socket.emit("presence:changed");
  assert.equal(counts.friends, 1);
  await getFriendLists();
  socket.emit("friendship:removed");
  await getFriendLists();
  assert.deepEqual(counts, { friends: 3, pending: 1, messages: 0 });
  socket.emit("disconnect");
  await getFriendLists();
  socket.emit("connect");
  await getFriendLists();
  assert.deepEqual(counts, { friends: 5, pending: 3, messages: 0 });
  cleanup();
  assert.equal(socket.eventNames().length, 0);
});

test("missing conversations and conflicting requests force fresh relationship checks", async t => {
  const counts = trackLists(t);
  await getFriendLists();
  for (const [action, status] of [[getFriendMessages, 404], [sendFriendRequest, 409]]) {
    globalThis.fetch.mock.mockImplementationOnce(async () => Response.json({}, { status }));
    await assert.rejects(action(5), { status });
    await getFriendLists();
  }
  assert.deepEqual(counts, { friends: 3, pending: 3, messages: 0 });
});
