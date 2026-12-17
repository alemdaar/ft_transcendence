import { studyMockEnabled } from "../mocks/study-request/config";
import { getSession } from "./requestActivity";

function storageKey(userId) {
  return `study-pending-proposals:${studyMockEnabled ? "demo" : "api"}:${userId}`;
}

function savedIds(userId) {
  try {
    const ids = JSON.parse(localStorage.getItem(storageKey(userId)));
    return Array.isArray(ids)
      ? ids.filter((id) => Number.isSafeInteger(id) && id > 0)
      : [];
  } catch {
    return [];
  }
}

function saveIds(userId, ids) {
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(ids));
  } catch {
    // A storage failure should not undo a proposal that the API already accepted.
  }
}

export function rememberStudyProposal(userId, id) {
  if (userId) saveIds(userId, [...new Set([...savedIds(userId), Number(id)])]);
}

export async function loadPendingStudyProposals(userId, activity, signal) {
  const pending = activity.filter((request) => request.status === "pending");
  if (!userId) return pending;

  const listed = new Map(
    activity.map((request) => [Number(request.id), request.status]),
  );
  const settledIds = new Set(
    savedIds(userId).filter(
      (id) => listed.has(id) && listed.get(id) !== "pending",
    ),
  );
  const missingIds = savedIds(userId).filter((id) => !listed.has(id));

  const results = await Promise.all(
    missingIds.map(async (id) => {
      try {
        const { succes: request } = await getSession(id, signal);
        return { id, request };
      } catch (error) {
        if (error.status === 403 || error.status === 404)
          return { id, request: null };
        throw error;
      }
    }),
  );
  signal.throwIfAborted();

  for (const { id, request } of results) {
    if (
      request?.status === "pending" &&
      Number(request.helper_id) === Number(userId)
    ) {
      pending.push(request);
    } else {
      settledIds.add(id);
    }
  }
  if (settledIds.size)
    saveIds(
      userId,
      savedIds(userId).filter((id) => !settledIds.has(id)),
    );
  return pending;
}
