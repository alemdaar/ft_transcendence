import { cleanText, contentLength } from "./textInput.js";

// The browser also accepts local domains such as student@campus. B1 requires a full address.
const emailPattern = /^(?:[a-z0-9_'+-]+\.)*[a-z0-9_'+-]*[a-z0-9_+-]@(?:[a-z0-9][a-z0-9-]*\.)+[a-z]{2,}$/;

export function emailError(value) {
  const email = value.trim().toLowerCase();
  if (!email) return "Enter your email address.";
  return email.length <= 254 && emailPattern.test(email) ? "" : "Enter a valid email address.";
}

// Check for blank input without changing the credentials sent to B1.
export function currentPasswordError(value) {
  return cleanText(value) ? "" : "Enter your password.";
}

export function newPasswordError(password, confirmation) {
  if (password.length > 128) return "Use at most 128 characters for your password.";
  if (contentLength(password) < 8) return "Use at least 8 characters, not counting spaces.";
  return password === confirmation ? "" : "Passwords do not match.";
}

export const avatarTypes = ["image/jpeg", "image/png", "image/webp"];

export async function avatarError(file) {
  const invalid = "Choose a valid JPEG, PNG, or WebP image.";
  if (!file.size || (file.type ? !avatarTypes.includes(file.type) : !/\.(?:jpe?g|png|webp)$/i.test(file.name))) return invalid;
  if (file.size > 3 * 1024 * 1024) return "Choose an image of 3 MB or less.";

  let url;
  try {
    url = URL.createObjectURL(file);
    const image = new Image();
    image.src = url;
    await image.decode();
    return image.naturalWidth * image.naturalHeight > 20_000_000
      ? "Choose an image of 20 megapixels or less."
      : "";
  } catch {
    return invalid;
  } finally {
    if (url) URL.revokeObjectURL(url);
  }
}
