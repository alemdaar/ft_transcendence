export function pollDelay(unchanged, failures) {
  if (failures) return Math.min(60_000, 10_000 * 2 ** (failures - 1));
  return unchanged >= 4 ? 20_000 : unchanged >= 2 ? 10_000 : 5_000;
}

// Schedule the next read only after this one finishes. A foreground refresh
// replaces the timer, so focus and network events cannot stack requests.
export function pollSession(read, onError, immediate = false) {
  const controller = new AbortController();
  let timer;
  let running = false;
  let unchanged = 0;
  let failures = 0;
  let nextAllowed = 0;
  const visible = () => !document.hidden && navigator.onLine !== false;

  function schedule(delay) {
    clearTimeout(timer);
    if (!controller.signal.aborted && visible() && !running) {
      timer = setTimeout(run, Math.max(delay, nextAllowed - Date.now()));
    }
  }

  async function run() {
    if (!visible() || running || controller.signal.aborted) return;
    running = true;
    let retryAfter = 0;
    try {
      const changed = await read(controller.signal);
      failures = 0;
      unchanged = changed ? 0 : unchanged + 1;
    } catch (error) {
      if (controller.signal.aborted) return;
      const stopped = [400, 401, 403, 404, 409].includes(error.status);
      if (Number.isFinite(error.retryAfter)) retryAfter = error.retryAfter * 1000;
      failures++;
      if (stopped) stop();
      onError(error, stopped);
    } finally {
      running = false;
      const delay = Math.max(retryAfter, pollDelay(unchanged, failures));
      nextAllowed = Date.now() + (failures ? delay : 5000);
      schedule(delay);
    }
  }

  function resume() { schedule(0); }
  function stop() {
    clearTimeout(timer);
    controller.abort();
    document.removeEventListener("visibilitychange", resume);
    window.removeEventListener("online", resume);
    window.removeEventListener("offline", resume);
  }
  document.addEventListener("visibilitychange", resume);
  window.addEventListener("online", resume);
  window.addEventListener("offline", resume);
  schedule(immediate ? 0 : 5000);
  return stop;
}
