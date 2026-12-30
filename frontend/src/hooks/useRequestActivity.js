import { useEffect, useRef, useState } from "react";
import { getActivity } from "../services/requestActivity";
import { activityReads } from "../services/readCache";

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
    async function load() {
      setState({ requests: [], loading: true, error: "" });
      try {
        const requests = await activityReads.read(scope, controller.signal, signal => getActivity(scope, signal));
        if (!controller.signal.aborted)
          setState({
            requests: requests.filter(
              (request) => !deletedIds.current.has(String(request.id)),
            ),
            loading: false,
            error: "",
          });
      } catch (error) {
        if (!controller.signal.aborted)
          setState({ requests: [], loading: false, error: error.message });
      }
    }
    load();
    return () => controller.abort();
  }, [scope, revision]);
  function removeRequest(id) {
    deletedIds.current.add(String(id));
    setState((previous) => ({
      ...previous,
      requests: previous.requests.filter(
        (request) => String(request.id) !== String(id),
      ),
    }));
  }
  function updateRequest(request) {
    setState(previous => ({
      ...previous,
      requests: previous.requests.map(item =>
        String(item.id) === String(request.id) ? { ...item, ...request } : item,
      ),
    }));
  }
  return {
    ...state,
    removeRequest,
    updateRequest,
    reload: () => setRevision((value) => value + 1),
  };
}
