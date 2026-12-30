// Share pending reads, but let each caller cancel its own subscription.
export function createReadCache(ttl, capacity = 40) {
  const entries = new Map();

  function clear(matches) {
    // A pending read may still finish for its caller, but cannot refill this cache.
    if (!matches) return entries.clear();
    for (const key of entries.keys()) {
      if (matches(key)) entries.delete(key);
    }
  }

  async function read(key, signal, load, lifetime) {
    signal?.throwIfAborted();
    let entry = entries.get(key);
    if (!entry || entry.expires <= Date.now()) {
      const controller = new AbortController();
      entry = { controller, consumers: 0, expires: Infinity };
      entries.set(key, entry);
      entry.promise = Promise.resolve().then(() => {
        controller.signal.throwIfAborted();
        return load(controller.signal);
      }).then(value => {
        entry.expires = Date.now() + (lifetime ? lifetime(value) : ttl);
        if (entries.get(key) !== entry) return value;
        if (entry.expires <= Date.now()) entries.delete(key);
        for (const [oldKey, old] of entries) {
          if (entries.size <= capacity) break;
          if (old.expires !== Infinity) entries.delete(oldKey);
        }
        return value;
      }).catch(error => {
        if (entries.get(key) === entry) entries.delete(key);
        throw error;
      });
    }

    entry.consumers++;
    function release() {
      if (--entry.consumers === 0 && entry.expires === Infinity) {
        if (entries.get(key) === entry) entries.delete(key);
        entry.controller.abort();
      }
    }
    signal?.addEventListener("abort", release, { once: true });
    try {
      const result = await entry.promise;
      signal?.throwIfAborted();
      return result;
    } finally {
      signal?.removeEventListener("abort", release);
      if (!signal?.aborted) release();
    }
  }

  return { read, clear, invalidate: key => entries.delete(key) };
}

export const groupReads = createReadCache(20_000);
export const activityReads = createReadCache(8_000);
export const progressReads = createReadCache(20_000);
export const friendReads = createReadCache(20_000, 2);

export function clearUserReads() {
  groupReads.clear();
  activityReads.clear();
  progressReads.clear();
  friendReads.clear();
}
