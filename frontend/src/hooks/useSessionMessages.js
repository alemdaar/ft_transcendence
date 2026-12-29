import { useEffect, useState } from "react";
import { getSessionMessages } from "../services/studySessions";

export default function useSessionMessages(id) {
  const [state, setState] = useState({
    messages: [],
    loading: true,
    error: "",
  });
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let timer;
    async function load(initial = false) {
      if (initial) setState((previous) => ({ ...previous, loading: true, error: "" }));
      try {
        if (initial || !document.hidden) {
          const messages = await getSessionMessages(id, controller.signal);
          if (!controller.signal.aborted)
            setState({ messages, loading: false, error: "" });
        }
      } catch (error) {
        if (initial && !controller.signal.aborted)
          setState((previous) => ({
            ...previous,
            loading: false,
            error: error.message,
          }));
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(load, 5000);
      }
    }
    load(true);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [id, revision]);
  return { ...state, reload: () => setRevision((value) => value + 1) };
}
