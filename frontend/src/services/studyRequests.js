import { apiErrorMessage } from "../utils/apiError.js";
import { sortStudyRequests } from "../utils/studyRequestOrder.js";
import { studyFetch } from "./studyFetch";
import { validateMeetup, validateRequestText } from "../utils/requestText.js";

export async function getStudyRequests(signal) {
  const response = await studyFetch("/peer-request", {
    method: "GET",
    credentials: "include",
    headers: { Accept: "application/json" },
    signal,
  });
  const data = await response.json().catch(() => null);

  if (
    (response.ok || response.status === 404) &&
    data?.message === "No Posts Created Yet"
  )
    return [];
  if (!response.ok) {
    throw new Error(apiErrorMessage(data, "Could not load study requests."));
  }
  const posts = data?.allPost ?? data?.succes ?? data?.success;
  if (!Array.isArray(posts))
    throw new Error("The server returned an unexpected response.");
  return sortStudyRequests(posts, "oldest");
}

export async function createStudyRequest({ topic, mode, description }) {
  const text = validateRequestText({ topic, description });
  if (mode !== "online" && mode !== "insite") throw new Error("Choose a study mode.");

  const response = await studyFetch("/peer-request", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...text, mode }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(
      apiErrorMessage(data, "Could not create your study request."),
    );
  }
  return data;
}

export async function claimRequest(id, meetup) {
  const proposal = meetup ? validateMeetup(meetup) : null;
  const response = await studyFetch("/peer-request/" + id + "/claim", {
    method: "POST",
    ...(proposal
      ? {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(proposal),
        }
      : {}),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok)
    throw new Error(apiErrorMessage(data, "Could not claim the request."));
  return data;
}
