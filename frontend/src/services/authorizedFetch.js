import { getAccessToken, invalidateAccessToken } from "./accessToken";
import { groupReads, activityReads, progressReads } from "./readCache";
import { fetchApi } from "../utils/apiError.js";

export async function authorizedFetch(path, options = {}) {
  if (
    path !== "/api/study/gamification/leaderboard" &&
    !/^\/api\/study\/gamification\/users\/[1-9]\d*$/.test(path) &&
    !/^\/api\/(groups|study\/(peer-request|sessions))([/?]|$)/.test(path)
  )
    throw new Error("Unsupported authenticated service path.");
  options.signal?.throwIfAborted();
  let token = await getAccessToken();
  async function send() {
    options.signal?.throwIfAborted();
    const headers = new Headers(options.headers);
    headers.set("Authorization", "Bearer " + token);
    return fetchApi(path, { ...options, credentials: "include", headers });
  }
  let response = await send();
  if (response.status === 401) {
    invalidateAccessToken(token);
    options.signal?.throwIfAborted();
    token = await getAccessToken();
    response = await send();
    if (response.status === 401) invalidateAccessToken(token);
  }
  const changed = response.ok && options.method && options.method !== "GET";
  if (path.startsWith("/api/groups")) {
    if (changed || [403, 404, 409].includes(response.status)) {
      const groupId = path.split("/")[3];
      groupReads.clear(key => key.startsWith("/groups?") || key.startsWith(`group:${groupId}:`));
    }
  } else if (changed && !path.endsWith("/messages")) {
    activityReads.clear();
    if (path.endsWith("/completed")) progressReads.clear();
  }
  return response;
}
