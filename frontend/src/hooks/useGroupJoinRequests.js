import { useEffect, useState } from 'react';
import { getGroupJoinRequests } from '../services/groupPeople';

export default function useGroupJoinRequests(id) {
  const [state, setState] = useState({ requests: [], profilesLoaded: true, loading: true, error: '' });
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setState(previous => ({ ...previous, loading: true, error: '' }));
      try {
        const result = await getGroupJoinRequests(id, controller.signal);
        if (!controller.signal.aborted) setState({ requests: result.data, profilesLoaded: result.profilesLoaded, loading: false, error: '' });
      } catch (error) {
        if (!controller.signal.aborted) setState(previous => ({ ...previous, loading: false, error: error.message }));
      }
    }
    load();
    return () => controller.abort();
  }, [id, revision]);
  return { ...state, removeRequest: requestId => setState(previous => ({ ...previous, requests: previous.requests.filter(request => request.id !== requestId) })), reload: () => setRevision(value => value + 1) };
}
