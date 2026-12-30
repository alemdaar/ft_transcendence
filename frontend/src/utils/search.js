import { cleanText, contentLength } from "./textInput.js";

export const maxSearchWords = 6;
export const maxSearchLength = 80;
export const maxGroupSearchLength = 30;

export function normalizeSearch(value) {
  if (typeof value !== "string") return "";
  return value.split(/\s+/u).map(cleanText).filter(Boolean).join(" ");
}

export function isSearchable(query, maxLength = maxSearchLength) {
  return query.length <= maxLength && query.split(" ").length <= maxSearchWords && contentLength(query) >= 2;
}

export function limitSearch(value, maxLength = maxSearchLength) {
  const query = normalizeSearch(value);
  if (!query) return "";
  const words = query.split(" ");
  // Keep the separator so a seventh word cannot get appended to the sixth.
  const separator = words.length > maxSearchWords || /\s$/u.test(value) ? " " : "";
  return (words.slice(0, maxSearchWords).join(" ") + separator).slice(0, maxLength).replace(/[\uD800-\uDBFF]$/, "");
}

function normalize(value) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

export function matchKeywords(search) {
  const terms = normalize(search).split(/\s+/u).filter(Boolean);
  return text => {
    const normalized = normalize(text);
    return terms.every(term => normalized.includes(term));
  };
}
