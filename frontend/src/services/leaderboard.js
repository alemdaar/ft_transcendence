import { apiErrorMessage } from "../utils/apiError.js";
import { studyFetch } from "./studyFetch";

export async function getLeaderboard(signal) {
  const response = await studyFetch("/gamification/leaderboard", {
    method: "GET",
    headers: { Accept: "application/json" },
    signal,
  });
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(apiErrorMessage(data, "Could not load the leaderboard."));
  }

  const helpers = data?.success ?? data?.succes;
  if (!Array.isArray(helpers)) {
    throw new Error("The server returned an unexpected leaderboard response.");
  }
  return helpers;
}
