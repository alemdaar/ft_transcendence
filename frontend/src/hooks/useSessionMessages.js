import { useEffect, useState } from "react";
import { getSessionMessages } from "../services/studySessions";
import { pollSession } from "../utils/sessionPolling";

export default function useSessionMessages(id) {
  const [state, setState] = useState({
    messages: [],
    loading: true,
    error: "",
  });
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let lastId;
    return pollSession(async signal => {
      const messages = await getSessionMessages(id, signal);
      if (signal.aborted) return false;
      const latest = messages.at(-1)?.id ?? null;
      const changed = latest !== lastId;
      lastId = latest;
      setState(previous => {
        // A send can finish while an older history request is still in flight.
        if (Number(previous.messages.at(-1)?.id) > Number(latest)) {
          return { ...previous, loading: false, error: "" };
        }
        if (!changed && !previous.error && !previous.loading) return previous;
        return { messages, loading: false, error: "" };
      });
      return changed;
    }, (error, stopped) => {
      setState(previous => !stopped && !previous.loading ? previous :
        { ...previous, loading: false, error: error.message });
    }, true);
  }, [id, revision]);

  function reload() {
    setState(previous => ({ ...previous, loading: true, error: "" }));
    setRevision(value => value + 1);
  }

  function sent(message) {
    if (!message?.id || typeof message.text !== "string") return reload();
    setState(previous => previous.messages.some(item => item.id === message.id) ? previous : {
      ...previous,
      messages: [...previous.messages, message],
      error: "",
    });
  }
  return { ...state, reload, sent };
}
