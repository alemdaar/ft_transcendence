import { useEffect, useState } from "react";
import { getGroups } from "../services/groups";

export default function useSidebarGroups(userId, pathname) {
  const [result, setResult] = useState(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    getGroups({ scope: "mine" }, controller.signal)
      .then(({ data, pagination }) => {
        if (!controller.signal.aborted) {
          setResult({ userId, groups: data.slice(0, 4), groupCount: pagination.totalGroups });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setResult(previous => previous?.userId === userId ? previous : { userId, groups: null });
        }
      });
    return () => controller.abort();
  }, [userId, pathname, revision]);

  const current = result?.userId === userId ? result : null;
  return {
    groups: current?.groups ?? null,
    groupCount: current?.groupCount,
    loading: !current,
    refresh: () => setRevision(value => value + 1),
  };
}
