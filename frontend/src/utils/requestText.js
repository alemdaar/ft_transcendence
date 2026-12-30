import { cleanText, contentLength } from "./textInput.js";

export const minDescriptionLength = 10;

function textError(value, label, min, max) {
  if (contentLength(value) < min) {
    return `Enter a ${label} with at least ${min} characters, excluding spaces.`;
  }
  if (cleanText(value).length > max) return `Use at most ${max} characters for the ${label}.`;
  return "";
}

export function requestTextErrors({ topic, description }) {
  return {
    topic: textError(topic, "topic", 5, 100),
    description: textError(description, "description", minDescriptionLength, 255),
  };
}

export function meetupErrors({ specificSpot, meetTime }) {
  return {
    specificSpot: textError(specificSpot, "meeting spot", 5, 100),
    meetTime: /^([01]\d|2[0-3]):[0-5]\d$/.test(meetTime) ? "" : "Enter a valid meeting time.",
  };
}

export function validateRequestText(fields) {
  const { topic, description } = requestTextErrors(fields);
  if (topic || description) throw new Error(topic || description);
  return { topic: cleanText(fields.topic), description: cleanText(fields.description) };
}

export function validateMeetup(fields) {
  const { specificSpot, meetTime } = meetupErrors(fields);
  if (specificSpot || meetTime) throw new Error(specificSpot || meetTime);
  return { specificSpot: cleanText(fields.specificSpot), meetTime: fields.meetTime };
}
