import { useEffect, useState } from "react";
import { loadPendingStudyProposals } from "../services/pendingStudyProposals";

export default function usePendingStudyProposals(active, userId, requests) {
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    async function load() {
      try {
        const pending = await loadPendingStudyProposals(userId, requests, controller.signal);
        if (!controller.signal.aborted) setResult({ requests, userId, pending, error: "" });
      } catch (error) {
        if (!controller.signal.aborted) setResult({ requests, userId, pending: [], error: error.message });
      }
    }
    load();
    return () => controller.abort();
  }, [active, userId, requests]);

  if (result?.requests === requests && result.userId === userId) return result;
  return { pending: [], error: "", loading: active };
}
