import { groupFetch, readGroupResponse as readResponse } from './groupFetch';

export async function getGroups(
  { scope, page = 1, type = "", search = "", sort = "" },
  signal,
) {
  const query = new URLSearchParams({ scope, page: String(page) });
  if (scope === "discover") {
    if (type) query.set("type", type);
    if (search.trim()) query.set("search", search.trim());
    if (sort === "oldest") query.set("sort", sort);
  }
  const response = await groupFetch("/groups?" + query, {
    method: "GET",
    credentials: "include",
    headers: { Accept: "application/json" },
    signal,
  });
  const result = await readResponse(response);
  if (!Array.isArray(result?.data) || !result?.pagination) {
    throw new Error("The server returned an unexpected groups response.");
  }
  return result;
}

export async function getAllGroups(scope, signal) {
  const first = await getGroups({ scope }, signal);
  const data = [...first.data];
  for (let page = 2; page <= first.pagination.totalPages; page += 1) {
    const next = await getGroups({ scope, page }, signal);
    data.push(...next.data);
  }
  return { ...first, data };
}

export async function createGroup(group) {
  const name = group.name.trim();
  const description = group.description?.trim();
  if (name.length < 3) throw new Error("Enter a group name with at least 3 characters.");
  if (description === "") throw new Error("Enter a description for the group.");

  const response = await groupFetch("/groups", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...group, name, description }),
  });
  return readResponse(response);
}

async function groupRequest(id, method, suffix = "", signal) {
  if (!Number.isSafeInteger(Number(id)) || Number(id) <= 0)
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
