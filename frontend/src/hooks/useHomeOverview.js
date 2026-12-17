import { useEffect, useState } from "react";
import { getActivity } from "../services/requestActivity";
import { getGroups } from "../services/groups";

export default function useHomeOverview(userId) {
  const [state, setState] = useState({
    loading: true,
    mine: null,
    claimed: null,
    groupCount: null,
  });
  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    async function load() {
      setState({ loading: true, mine: null, claimed: null, groupCount: null });
      const [mine, claimed, groups] = await Promise.allSettled([
        getActivity("mine", controller.signal),
        getActivity("iclaimed", controller.signal),
        getGroups({ scope: "mine" }, controller.signal),
      ]);
      if (controller.signal.aborted) return;
      setState({
        loading: false,
        mine: mine.status === "fulfilled" ? mine.value : null,
        claimed: claimed.status === "fulfilled" ? claimed.value : null,
        groupCount:
          groups.status === "fulfilled"
            ? groups.value.pagination.totalGroups
            : null,
      });
    }
    load();
    return () => controller.abort();
  }, [userId]);
  return state;
}
