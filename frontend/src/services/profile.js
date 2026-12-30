import { apiErrorMessage, fetchApi } from "../utils/apiError.js";
import { isSearchable, normalizeSearch } from "../utils/search";
import { studyFetch } from "./studyFetch";

export async function searchUsers(query, signal) {
  const q = normalizeSearch(query);
  if (!isSearchable(q)) throw new Error("Enter a valid search.");
  await Promise.resolve();
  signal?.throwIfAborted();
  const response = await fetchApi(`/api/users/search?${new URLSearchParams({ q })}`, { credentials: "include", signal });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(apiErrorMessage(data, "Could not search for users."));
  if (!Array.isArray(data?.users)) throw new Error("The server returned unexpected search results.");
  return data.users;
}

export async function getUserProfile(userId, signal) {
  if (!/^[1-9]\d*$/.test(userId) || Number(userId) > 2147483647) throw new Error("Invalid user ID.");
  await Promise.resolve();
  signal?.throwIfAborted();
  const response = await fetchApi(`/api/users/${userId}`, {
    credentials: "include",
    headers: { Accept: "application/json" },
    signal,
  });
  if (response.status === 404) return null;

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(apiErrorMessage(data, "Could not load the profile."));
  }
  if (String(data?.user?.id) !== String(userId)) {
    throw new Error("The server returned an unexpected profile.");
  }
  return data.user;
}

export async function getUserProgress(userId, signal) {
  const response = await studyFetch(`/gamification/users/${userId}`, {
    headers: { Accept: "application/json" },
    signal,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(apiErrorMessage(data, "Could not load study progress."));
  }

  const progress = data?.succes ?? data?.success;
  const totalXp = progress?.totalXp?.totalXp ?? progress?.totalXp;
  const { currLvl, nextLevel, remainingXp, pourcentage } = progress?.stateLvlXp ?? {};
  if (
    !Number.isFinite(totalXp) ||
    !Number.isSafeInteger(currLvl?.level) || typeof currLvl.name !== "string" ||
    (nextLevel !== null && (!Number.isSafeInteger(nextLevel?.level) || typeof nextLevel.name !== "string")) ||
    !Number.isFinite(remainingXp) ||
    !Number.isFinite(pourcentage) || pourcentage < 0 || pourcentage > 100 ||
    !Array.isArray(progress?.userBadges)
  ) {
    throw new Error("The server returned unexpected study progress.");
  }

  return { totalXp, currLvl, nextLevel, remainingXp, pourcentage, badges: progress.userBadges };
}
