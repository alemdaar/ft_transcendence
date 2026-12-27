import { apiErrorMessage } from "../utils/apiError.js";
import { sortStudyRequests } from "../utils/studyRequestOrder.js";
import { studyFetch } from "./studyFetch";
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
  const cleanTopic = topic.trim();
  const cleanDescription = description.trim();
  if (cleanTopic.length < 5) throw new Error("Enter a topic with at least 5 characters.");
  if (cleanDescription.length < 10) throw new Error("Enter a description with at least 10 characters.");

  const response = await studyFetch("/peer-request", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ topic: cleanTopic, mode, description: cleanDescription }),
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
  const response = await studyFetch("/peer-request/" + id + "/claim", {
    method: "POST",
    ...(meetup
      ? {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(meetup),
        }
      : {}),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok)
    throw new Error(apiErrorMessage(data, "Could not claim the request."));
  return data;
}
