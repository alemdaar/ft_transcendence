import { normalizeProfile } from "./sessionProfiles.js";

export function normalizeGroupPeople(result, kind) {
  if (!Array.isArray(result?.data))
    throw new Error("The server returned an unexpected group list.");
  const ids = new Set();
  const data = result.data.map((row) => {
    const id = Number(row?.id);
    const userID = Number(row?.userID);
    if (
      !Number.isSafeInteger(id) ||
      id <= 0 ||
      !Number.isSafeInteger(userID) ||
      userID <= 0 ||
      ids.has(id)
    ) {
      throw new Error("The server returned an invalid group list entry.");
    }
    if (
      kind === "members" &&
      !["OWNER", "ADMIN", "MEMBER"].includes(row.role)
    ) {
      throw new Error("The server returned an invalid member role.");
    }
    ids.add(id);
    return { ...row, id, userID, profile: normalizeProfile(row.profile) };
  });
  return { data, profilesLoaded: result.ProfilesLoaded === true };
}

export function isGroupOwner(members, userId) {
  const id = Number(userId);
  return (
    Number.isSafeInteger(id) &&
    id > 0 &&
    members.some((member) => member.userID === id && member.role === "OWNER")
  );
}
