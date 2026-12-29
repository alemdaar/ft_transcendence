import { apiErrorMessage } from "../utils/apiError";

async function request(path, { method = "GET", body, signal } = {}) {
  const response = await fetch("/api/friends" + path, {
    method,
    credentials: "include",
    signal,
    ...(body && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });
  if (response.status === 204) return;
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(apiErrorMessage(data, "Could not complete the friend request."));
    error.status = response.status;
    throw error;
  }
  return data;
}

export async function getFriends(signal) {
  const data = await request("", { signal });
  if (!Array.isArray(data?.friends)) throw new Error("The server returned an unexpected friends list.");
  return data.friends;
}

export async function getFriendLists(signal) {
  const [pending, friends] = await Promise.all([
    request("/requests", { signal }),
    getFriends(signal),
  ]);
  if (![pending?.incoming, pending?.outgoing].every(Array.isArray)) {
    throw new Error("The server returned unexpected friend lists.");
  }
  return { ...pending, friends };
}

export const sendFriendRequest = receiverId => request("/requests", { method: "POST", body: { receiverId } });
export const acceptFriendRequest = id => request(`/requests/${id}/accept`, { method: "PATCH" });
export const declineFriendRequest = id => request(`/requests/${id}/decline`, { method: "DELETE" });
export const cancelFriendRequest = id => request(`/requests/${id}/cancel`, { method: "DELETE" });
export const removeFriend = id => request(`/${id}`, { method: "DELETE" });
export const getFriendMessages = (id, before, signal) =>
  request(`/${id}/messages${before ? `?before=${before}` : ""}`, { signal });
export const sendFriendMessage = (id, content) =>
  request(`/${id}/messages`, { method: "POST", body: { content } });
