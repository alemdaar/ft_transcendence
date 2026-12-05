import { useEffect, useState } from "react";
import { getSession } from "../services/requestActivity";

export default function useStudySession(id) {
  const [state, setState] = useState({ data: null, loading: true, error: "" });
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setState({ data: null, loading: true, error: "" });
      try {
        const data = await getSession(id, controller.signal);
        if (!controller.signal.aborted)
          setState({ data, loading: false, error: "" });
      } catch (error) {
        if (!controller.signal.aborted)
          setState({ data: null, loading: false, error: error.message });
      }
    }
    load();
    return () => controller.abort();
  }, [id, revision]);
  const awaitingDecision =
    state.data?.succes.mode === "insite" &&
    state.data.succes.status === "pending";
  useEffect(() => {
    if (!awaitingDecision) return;
    const controller = new AbortController();
    let busy = false;
    async function refresh() {
      if (busy || document.visibilityState === "hidden") return;
      busy = true;
      try {
        const data = await getSession(id, controller.signal);
        if (!controller.signal.aborted)
          setState({ data, loading: false, error: "" });
      } catch (error) {
        if (!controller.signal.aborted)
          setState({
            data: null,
            loading: false,
            error: [403, 404].includes(error.status)
              ? "This meetup proposal is no longer available. It may have been declined or cancelled."
              : error.message,
          });
      } finally {
        busy = false;
      }
    }
    const timer = setInterval(refresh, 10000);
    window.addEventListener("focus", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      controller.abort();
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [id, awaitingDecision]);
  function updateRequest(update) {
    setState((previous) =>
      previous.data
        ? {
            ...previous,
            data: { ...previous.data, succes: update(previous.data.succes) },
          }
        : previous,
    );
  }
  return {
    ...state,
    updateRequest,
    reload: () => setRevision((value) => value + 1),
  };
}
