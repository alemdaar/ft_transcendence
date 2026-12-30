import { useEffect, useState } from 'react';
import { getStudyRequests } from '../services/studyRequests';
import { activityReads } from '../services/readCache';

export default function useStudyRequests(enabled = true) {
  const [requests, setRequests] = useState([]);
  const [feedLoading, setFeedLoading] = useState(true);
  const [feedError, setFeedError] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    async function loadFeed() {
      setFeedLoading(true);
      setFeedError("");
      try {
        const posts = await activityReads.read("feed", controller.signal, getStudyRequests);
        if (!controller.signal.aborted) setRequests(posts);
      } catch (err) {
        if (!controller.signal.aborted) setFeedError(err instanceof Error ? err.message : "Could not load study requests.");
      } finally {
        if (!controller.signal.aborted) setFeedLoading(false);
      }
    }
    loadFeed();
    return () => controller.abort();
  }, [enabled, refresh]);


  function reload() {
    setRefresh(value => value + 1);
  }
  function removeRequest(id) {
    setRequests(posts => posts.filter(post => String(post.id) !== String(id)));
  }
  return { requests, loading: feedLoading, error: feedError, reload, removeRequest };
}
