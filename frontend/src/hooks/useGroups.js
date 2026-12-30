import { useEffect, useState } from "react";
import { getAllGroups, getGroups } from "../services/groups";

export default function useGroups({ scope, page, type, search, sort, allPages = false, enabled = true }) {
  const [result, setResult] = useState(null);
  const [revision, setRevision] = useState(0);
  const key = JSON.stringify([scope, page, type, search, sort, enabled, revision]);
  // On a single page the displayed list already covers every local filter.
  const singlePage = result?.key === key && result.pagination?.totalPages <= 1;
  const fetchAll = singlePage ? result.allPages : allPages;

  useEffect(() => {
    if (!enabled) return;

    const controller = new AbortController();
    async function load() {
      try {
        const data = fetchAll
          ? await getAllGroups(scope, controller.signal)
          : await getGroups({ scope, page, type, search, sort }, controller.signal);
        if (!controller.signal.aborted) {
          setResult({
            key,
            allPages: fetchAll,
            groups: data.data,
            pagination: data.pagination,
            loading: false,
            error: "",
          });
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setResult({
            key,
            allPages: fetchAll,
            groups: [],
            pagination: null,
            loading: false,
            error: error.message || "Could not load groups.",
          });
        }
      }
    }
    load();
    return () => controller.abort();
  }, [scope, page, type, search, sort, fetchAll, enabled, key]);

  function reload() {
    setRevision((value) => value + 1);
  }
  if (result?.key !== key || result.allPages !== fetchAll) {
    return { groups: [], pagination: null, loading: true, error: "", reload };
  }
  return { ...result, reload };
}
