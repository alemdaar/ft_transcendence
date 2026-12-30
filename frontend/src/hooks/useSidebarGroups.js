import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { getGroups } from "../services/groups";

const desktop = "(min-width: 64rem)";
function subscribe(callback) {
  const query = window.matchMedia(desktop);
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}
const isDesktop = () => window.matchMedia(desktop).matches;

export default function useSidebarGroups(userId, onGroupsPage, sidebarOpen) {
  const wide = useSyncExternalStore(subscribe, isDesktop, () => false);
  const [result, setResult] = useState(null);
  const [revision, setRevision] = useState(0);
  const loaded = useRef(null);

  useEffect(() => {
    if (!userId || (!wide && !sidebarOpen)) return;
    if (!sidebarOpen && !onGroupsPage && loaded.current?.userId === userId && loaded.current.revision === revision) return;
    const controller = new AbortController();
    getGroups({ scope: "mine" }, controller.signal)
      .then(({ data, pagination }) => {
        if (!controller.signal.aborted) {
          loaded.current = { userId, revision };
          setResult({ userId, groups: data.slice(0, 4), groupCount: pagination.totalGroups });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setResult(previous => previous?.userId === userId ? previous : { userId, groups: null });
        }
      });
    return () => controller.abort();
  }, [userId, onGroupsPage, revision, wide, sidebarOpen]);

  const current = result?.userId === userId ? result : null;
  return {
    groups: current?.groups ?? null,
    groupCount: current?.groupCount,
    loading: !current,
    refresh: () => setRevision(value => value + 1),
  };
}
