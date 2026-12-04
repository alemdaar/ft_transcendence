import { useEffect, useRef, useState } from "react";
import { getActivity } from "../services/requestActivity";

export default function useRequestActivity(scope) {
  const [state, setState] = useState({
    requests: [],
    loading: true,
    error: "",
  });
  const [revision, setRevision] = useState(0);
  const deletedIds = useRef(new Set());
  useEffect(() => {
    const controller = new AbortController();
    let busy = false;
    async function load(quiet = false) {
      if (busy || (quiet && document.visibilityState === "hidden")) return;
      busy = true;
      if (!quiet) setState({ requests: [], loading: true, error: "" });
      try {
        const requests = await getActivity(scope, controller.signal);
        if (!controller.signal.aborted)
          setState({
            requests: requests.filter(request => !deletedIds.current.has(String(request.id))),
            loading: false,
            error: "",
          });
      } catch (error) {
        if (!controller.signal.aborted)
          setState({ requests: [], loading: false, error: error.message });
      } finally {
        busy = false;
      }
    }
    load();
    const refresh = () => load(true);
    const timer = setInterval(refresh, 10000);
    window.addEventListener("focus", refresh);
    window.addEventListener("storage", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("storage", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [scope, revision]);
  function removeRequest(id) {
    deletedIds.current.add(String(id));
    setState(previous => ({
      ...previous,
      requests: previous.requests.filter(request => String(request.id) !== String(id)),
    }));
  }
  return { ...state, removeRequest, reload: () => setRevision((value) => value + 1) };
}
