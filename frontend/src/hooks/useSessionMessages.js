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
    async function load() {
      setState((previous) => ({ ...previous, loading: true, error: "" }));
      try {
        const messages = await getSessionMessages(id, controller.signal);
        if (!controller.signal.aborted)
          setState({ messages, loading: false, error: "" });
      } catch (error) {
        if (!controller.signal.aborted)
          setState((previous) => ({
            ...previous,
            loading: false,
            error: error.message,
          }));
      }
    }
    load();
    return () => controller.abort();
  }, [id, revision]);
  return { ...state, reload: () => setRevision((value) => value + 1) };
}
