import { useEffect, useState } from 'react';
import { readGroupMembers } from '../services/groupPeople';

export default function useGroupMembers(id) {
  const [state, setState] = useState({ members: [], profilesLoaded: true, loading: true, error: '' });
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setState(previous => ({ ...previous, loading: true, error: '' }));
      try {
        const result = await readGroupMembers(id, controller.signal);
        if (!controller.signal.aborted) setState({ members: result.data, profilesLoaded: result.profilesLoaded, loading: false, error: '' });
      } catch (error) {
        if (!controller.signal.aborted) setState(previous => ({ ...previous, loading: false, error: error.message }));
      }
    }
    load();
    return () => controller.abort();
  }, [id, revision]);
  return {
    ...state,
    reload: () => setRevision(value => value + 1),
    updateRole: (id, role) => setState(previous => ({ ...previous, members: previous.members.map(member => member.id === id ? { ...member, role } : member) })),
    removeMember: (id) => setState(previous => ({
      ...previous,
      members: previous.members.filter(member => member.id !== id),
    })),
  };
}
