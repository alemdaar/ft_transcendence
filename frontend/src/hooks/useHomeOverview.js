import { useEffect, useState } from "react";
import { getActivity } from "../services/requestActivity";

const emptyOverview = { loading: true, mine: null, claimed: null };

export default function useHomeOverview(userId) {
  const [state, setState] = useState(emptyOverview);
  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    async function load() {
      setState({ ...emptyOverview, userId });
      const [mine, claimed] = await Promise.allSettled([
        getActivity("mine", controller.signal),
        getActivity("iclaimed", controller.signal),
      ]);
      if (controller.signal.aborted) return;
      setState({
        userId,
        loading: false,
        mine: mine.status === "fulfilled" ? mine.value : null,
        claimed: claimed.status === "fulfilled" ? claimed.value : null,
      });
    }
    load();
    return () => controller.abort();
  }, [userId]);
  return state.userId === userId ? state : emptyOverview;
}
