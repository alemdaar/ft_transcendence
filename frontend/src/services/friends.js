import { apiErrorMessage, fetchApi } from "../utils/apiError.js";
import { friendReads } from "./readCache.js";
import { cleanText } from "../utils/textInput.js";

// Keep listening while the friends page is unmounted. Only visible views refetch.
export function watchFriendChanges(socket) {
  const invalidateFriends = () => friendReads.invalidate("friends");
  let disconnected = false;
  function disconnect() {
    disconnected = true;
    friendReads.clear();
  }
  function connect() {
    if (disconnected) friendReads.clear();
    disconnected = false;
  }
  socket.on("presence:changed", invalidateFriends);
  socket.on("friendship:removed", invalidateFriends);
  socket.on("disconnect", disconnect);
  socket.on("connect", connect);
  return () => {
    socket.off("presence:changed", invalidateFriends);
    socket.off("friendship:removed", invalidateFriends);
    socket.off("disconnect", disconnect);
    socket.off("connect", connect);
  };
}

async function request(path, { method = "GET", body, signal } = {}) {
  if (signal) {
    await Promise.resolve();
    signal.throwIfAborted();
  }
  const response = await fetchApi("/api/friends" + path, {
    method,
    credentials: "include",
    signal,
    ...(body && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });
  // A conflict or missing relationship can mean another client changed the lists.
  if ([401, 404, 409].includes(response.status)) friendReads.clear();
  if (response.status === 204) return;
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(apiErrorMessage(data, "Could not complete the friend request."));
    error.status = response.status;
    throw error;
  }
  return data;
}

export function getFriends(signal) {
  return friendReads.read("friends", signal, async sharedSignal => {
    const data = await request("", { signal: sharedSignal });
    if (!Array.isArray(data?.friends)) throw new Error("The server returned an unexpected friends list.");
    return data.friends;
  });
}

function getPendingRequests(signal) {
  return friendReads.read("pending", signal, async sharedSignal => {
    const data = await request("/requests", { signal: sharedSignal });
    if (![data?.incoming, data?.outgoing].every(Array.isArray)) {
      throw new Error("The server returned unexpected friend lists.");
    }
    return data;
  });
}

export async function getFriendLists(signal) {
  const [pending, friends] = await Promise.all([
    getPendingRequests(signal),
    getFriends(signal),
  ]);
  return { ...pending, friends };
}

export async function getProfileFriendLists(userId, signal) {
  const friends = await getFriends(signal);
  if (friends.some(row => row.friend.id === userId)) return { friends, incoming: [], outgoing: [] };
  return { friends, ...await getPendingRequests(signal) };
}

export async function sendFriendRequest(receiverId) {
  if (!Number.isInteger(receiverId) || receiverId < 1 || receiverId > 2147483647) throw new Error("Invalid user ID.");
  const data = await request("/requests", { method: "POST", body: { receiverId } });
  friendReads.invalidate("pending");
  if (!data?.friendship?.id) throw new Error("Could not confirm the friend request.");
  return data;
}
export async function acceptFriendRequest(id) {
  const data = await request(`/requests/${id}/accept`, { method: "PATCH" });
  friendReads.clear();
  return data;
}

async function dismissRequest(id, action) {
  await request(`/requests/${id}/${action}`, { method: "DELETE" });
  friendReads.invalidate("pending");
}
export const declineFriendRequest = id => dismissRequest(id, "decline");
export const cancelFriendRequest = id => dismissRequest(id, "cancel");
export async function removeFriend(id) {
  await request(`/${id}`, { method: "DELETE" });
  friendReads.invalidate("friends");
}

export async function getFriendMessages(id, before, signal) {
  const data = await request(`/${id}/messages${before ? `?before=${before}` : ""}`, { signal });
  if (!Array.isArray(data?.messages)) throw new Error("Could not load messages.");
  return data;
}

export async function sendFriendMessage(id, content) {
  const text = cleanText(content);
  if (!text || text.length > 2000) throw new Error("Write a message between 1 and 2,000 characters.");
  const data = await request(`/${id}/messages`, { method: "POST", body: { content: text } });
  if (!data?.message?.id) throw new Error("Could not confirm message delivery.");
  return data;
}
