// Ignore invisible padding without breaking joined emoji or accented words.
const visible = /[^\s\p{Cc}\p{Cf}\p{Cs}\p{M}\p{Default_Ignorable_Code_Point}\u2800]/u;
const padding = /[\s\p{Cc}\p{Cf}\u115f\u1160\u2800\u3164\uffa0]/u;
const graphemes = typeof Intl.Segmenter === "function"
  ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
  : null;

export function cleanText(value) {
  if (typeof value !== "string" || !visible.test(value)) return "";
  let start = 0;
  let end = value.length;
  while (start < end && padding.test(value[start])) start++;
  while (end > start && padding.test(value[end - 1])) end--;
  return value.slice(start, end);
}

// Minimums count what the user can see. Maximums still apply to the actual payload.
export function contentLength(value) {
  const text = cleanText(value);
  let count = 0;
  for (const part of graphemes ? graphemes.segment(text) : text) {
    if (visible.test(part.segment ?? part)) count++;
  }
  return count;
}
