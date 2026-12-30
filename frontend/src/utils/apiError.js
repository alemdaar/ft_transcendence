export function apiErrorMessage(data, fallback) {
  const error = data?.error || data?.Error || data?.message;
  if (typeof error === "string" && error.trim()) return error;
  if (Array.isArray(error)) {
    const messages = error
      .map((item) => (typeof item === "string" ? item : item?.message))
      .filter(message => typeof message === "string" && message.trim());
    if (messages.length) return messages.join(" ");
  }
  return fallback;
}

export async function fetchApi(path, options) {
  try {
    return await fetch(path, options);
  } catch (error) {
    if (error?.name === "AbortError" || options?.signal?.aborted || !(error instanceof TypeError)) throw error;
    const message = globalThis.navigator?.onLine === false
      ? "You’re offline. Reconnect and try again."
      : "Couldn’t reach the server. Check your connection and try again.";
    throw new Error(message, { cause: error });
  }
}
