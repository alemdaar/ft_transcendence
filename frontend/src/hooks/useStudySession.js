import { useEffect, useState } from "react";
import { getSession } from "../services/requestActivity";

export default function useStudySession(id) {
  const [state, setState] = useState({ data: null, loading: true, error: "" });
  const [revision, setRevision] = useState(0);
  const request = state.data?.succes;
  const waitingForArrival = request?.mode === "insite" && request.status === "claimed" &&
    Boolean(request.meetup) && !(request.meetup.asker_arrived && request.meetup.helper_arrived);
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
  useEffect(() => {
    if (!waitingForArrival) return;
    const controller = new AbortController();
    let timer;
    async function refreshArrival() {
      try {
        if (!document.hidden) {
          const { succes: latest } = await getSession(id, controller.signal);
          if (!controller.signal.aborted && latest.meetup) {
            setState(previous => {
              const current = previous.data?.succes;
              if (!current?.meetup || current.status !== "claimed") return previous;
              const meetup = { ...current.meetup };
              for (const key of ["asker_on_way", "asker_arrived", "helper_on_way", "helper_arrived"]) {
                if (latest.meetup[key] === true) meetup[key] = true;
              }
              return { ...previous, data: { ...previous.data, succes: { ...current, meetup } } };
            });
          }
        }
      } catch {
        // Keep the current meetup visible and retry on the next check.
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(refreshArrival, 5000);
      }
    }
    timer = setTimeout(refreshArrival, 5000);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [id, waitingForArrival]);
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
