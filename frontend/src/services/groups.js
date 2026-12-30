import { groupFetch, readGroupResponse as readResponse } from './groupFetch';
import { groupReads } from './readCache.js';
import { validateGroup } from '../utils/groupForm.js';
import { isSearchable, normalizeSearch, maxGroupSearchLength, maxSearchWords } from '../utils/search.js';

export async function getGroups(
  { scope, page = 1, type = "", search = "", sort = "" },
  signal,
) {
  const query = new URLSearchParams({ scope, page: String(page) });
  if (scope === "discover") {
    if (type) query.set("type", type);
    const name = normalizeSearch(search);
    if (search && !isSearchable(name, maxGroupSearchLength)) {
      throw new Error(`Search with 2–${maxGroupSearchLength} characters and up to ${maxSearchWords} words.`);
    }
    if (name) query.set("search", name);
    if (sort === "oldest") query.set("sort", sort);
  }
  const path = "/groups?" + query;
  return groupReads.read(path, signal, sharedSignal => loadGroups(path, sharedSignal));
}

async function loadGroups(path, signal) {
  const response = await groupFetch(path, {
    method: "GET",
    credentials: "include",
    headers: { Accept: "application/json" },
    signal,
  });
  const result = await readResponse(response);
  if (!Array.isArray(result?.data) || !Number.isSafeInteger(result?.pagination?.totalPages) || result.pagination.totalPages < 0) {
    throw new Error("The server returned an unexpected groups response.");
  }
  return result;
}

export async function getAllGroups(scope, signal) {
  const first = await getGroups({ scope }, signal);
  const data = [...first.data];
  for (let page = 2; page <= first.pagination.totalPages; page += 1) {
    signal?.throwIfAborted();
    const next = await getGroups({ scope, page }, signal);
    if (!next.data.length) break;
    data.push(...next.data);
  }
  return { ...first, data };
}

export async function createGroup(group) {
  const { data, errors } = validateGroup(group);
  const message = Object.values(errors)[0];
  if (message) throw new Error(message);

  const response = await groupFetch("/groups", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  return readResponse(response);
}

async function groupRequest(id, method, suffix = "", signal) {
  if (!/^[1-9]\d*$/.test(id) || Number(id) > 2147483647)
    throw new Error("Invalid group ID.");
  const response = await groupFetch("/groups/" + Number(id) + suffix, {
    method,
    credentials: "include",
    headers: { Accept: "application/json" },
    signal,
  });
  return readResponse(response);
}

export async function getGroup(id, signal) {
  const group = await groupRequest(id, "GET", "", signal);
  if (!group || Number(group.id) !== Number(id))
    throw new Error("The server returned an unexpected group response.");
  return group;
}
export const joinGroup = (id) => groupRequest(id, "POST", "/join");
export const requestGroupJoin = (id) =>
  groupRequest(id, "POST", "/join-request");
export const deleteGroup = (id) => groupRequest(id, "DELETE");
