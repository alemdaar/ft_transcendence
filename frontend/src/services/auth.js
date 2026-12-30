import { clearAccessToken } from "./accessToken";
import { apiErrorMessage, fetchApi } from "../utils/apiError.js";
import { clearUserReads } from "./readCache";

function clearSession() {
  clearAccessToken();
  clearUserReads();
}

async function authRequest(
  path,
  { body, signal, method = body === undefined ? "GET" : "POST" } = {},
) {
  const multipart = body instanceof FormData;
  if (signal) {
    await Promise.resolve();
    signal.throwIfAborted();
  }
  const response = await fetchApi("/auth/" + path, {
    method,
    credentials: "include",
    signal,
    headers: {
      Accept: "application/json",
      ...(body === undefined || multipart ? {} : { "Content-Type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: multipart ? body : JSON.stringify(body) }),
  });
  const data = await response.json().catch(() => null);
  signal?.throwIfAborted();
  if (!response.ok) {
    const message = data?.details?.[0]?.message || apiErrorMessage(data, "Authentication request failed.");
    const error = new Error(message);
    error.status = response.status;
    error.retryAfter =
      Number(data?.retryAfter || response.headers.get("Retry-After")) || 0;
    throw error;
  }
  if (!data) throw new Error("The server returned an unexpected response.");
  return data;
}

export async function getCurrentUser(signal) {
  try {
    const { user } = await authRequest("me", { signal });
    if (!user?.id)
      throw new Error("The server returned an invalid user profile.");
    return user;
  } catch (error) {
    if (error.status === 401) {
      clearSession();
      return null;
    }
    throw error;
  }
}
export async function login(email, password) {
  clearSession();
  return authRequest("login", { body: { email, password } });
}
export async function logout() {
  try {
    const data = await authRequest("logout", { method: "POST" });
    clearSession();
    return data;
  } catch (error) {
    if (error.status !== 401) throw error;
    clearSession();
  }
}
export const register = (data) => authRequest("register", { body: data });
export const verifyEmail = (email, code) =>
  authRequest("verify-email", { body: { email, code } });
export const resendCode = (email) =>
  authRequest("resend-code", { body: { email } });

export const updateProfile = (fields) =>
  authRequest("me", { method: "PATCH", body: fields });

export async function changePassword(fields) {
  await authRequest("change-password", { body: fields });
  clearSession();
}

export const forgotPassword = (email) =>
  authRequest("forgot-password", { body: { email } });

export async function resetPassword(fields) {
  await authRequest("reset-password", { body: fields });
  clearSession();
}

export function uploadAvatar(file) {
  const body = new FormData();
  body.append("avatar", file);
  return authRequest("me/avatar", { body });
}
