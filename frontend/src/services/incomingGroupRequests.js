import { readGroupJoinRequests, readGroupRole } from "./groupPeople";
import { getAllGroups } from "./groups";

export async function getIncomingGroupRequests(userId, signal) {
  const { data: groups } = await getAllGroups("mine", signal);
  const teams = new Map();
  for (const group of groups) {
    if (group.type === "team") teams.set(group.id, group);
  }

  const teamGroups = [...teams.values()];
  const requests = [];
  let incomplete = false;
  const batchSize = 3;

  async function loadGroupRequests(group) {
    const role = await readGroupRole(group.id, userId, signal);
    if (role !== "OWNER") return [];

    const { data } = await readGroupJoinRequests(group.id, signal);
    return data.map((request) => ({ ...request, group }));
  }

  for (let start = 0; start < teamGroups.length; start += batchSize) {
    signal?.throwIfAborted();
    const results = await Promise.allSettled(
      teamGroups.slice(start, start + batchSize).map(loadGroupRequests),
    );
    for (const result of results) {
      if (result.status === "fulfilled") requests.push(...result.value);
      else incomplete = true;
    }
  }
  signal?.throwIfAborted();

  requests.sort((a, b) =>
    (Date.parse(b.requestedAt) || 0) - (Date.parse(a.requestedAt) || 0) || b.id - a.id,
  );
  return { requests, incomplete };
}
