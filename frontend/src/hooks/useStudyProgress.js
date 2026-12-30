import { useEffect, useState } from "react";
import { getUserProgress } from "../services/profile";
import { progressReads } from "../services/readCache";

export default function useStudyProgress(userId, refreshKey) {
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (userId == null) return;
    const controller = new AbortController();
    progressReads.read(userId, controller.signal, signal => getUserProgress(userId, signal))
      .then(progress => {
        if (!controller.signal.aborted) setResult({ userId, progress });
      })
      .catch(error => {
        if (!controller.signal.aborted) {
          setResult({ userId, error: error.message || "Could not load study progress." });
        }
      });
    return () => controller.abort();
  }, [userId, refreshKey, attempt]);

  function retry() {
    setResult(null);
    setAttempt(value => value + 1);
  }

  const current = result?.userId === userId ? result : null;
  return { progress: current?.progress, error: current?.error, retry };
}
