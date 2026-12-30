import { useEffect, useState } from "react";
import { getSession } from "../services/requestActivity";
import { pollSession } from "../utils/sessionPolling";

const arrivalFields = ["asker_on_way", "asker_arrived", "helper_on_way", "helper_arrived"];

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
    let lastFlags = "";
    return pollSession(async signal => {
      const { succes: latest } = await getSession(id, signal);
      if (signal.aborted || !latest.meetup) return false;
      const arrived = arrivalFields.filter(key => latest.meetup[key] === true);
      const flags = arrived.join(",");
      if (flags === lastFlags) return false;
      lastFlags = flags;
      setState(previous => {
        const current = previous.data?.succes;
        if (!current?.meetup || current.status !== "claimed") return previous;
        const meetup = { ...current.meetup };
        for (const key of arrived) meetup[key] = true;
        return { ...previous, data: { ...previous.data, succes: { ...current, meetup } } };
      });
      return true;
    }, (error, stopped) => {
      if (stopped) {
        setState({ data: null, loading: false, error: error.message });
      }
    });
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
