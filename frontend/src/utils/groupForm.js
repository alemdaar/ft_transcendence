import { cleanText, contentLength } from "./textInput.js";

export function validateGroup({ name, description, type, memberLimit }) {
  const data = { name: cleanText(name), type };
  const errors = {};

  if (contentLength(data.name) < 3) {
    errors.name = "Enter a group name with at least 3 characters, excluding spaces.";
  } else if (data.name.length > 30) {
    errors.name = "Use up to 30 characters for the group name.";
  }
  if (description !== undefined) {
    data.description = cleanText(description);
    if (!data.description) {
      errors.description = "Enter a description for the group.";
    } else if (data.description.length > 300) {
      errors.description = "Use up to 300 characters for the description.";
    }
  }
  if (type === "team") {
    if (!Number.isInteger(memberLimit) || memberLimit < 2 || memberLimit > 6) {
      errors.memberLimit = "Enter a whole number from 2 to 6.";
    }
    data.memberLimit = memberLimit;
  } else if (type !== "general") {
    errors.type = "Choose General or Team.";
  }
  return { data, errors };
}
