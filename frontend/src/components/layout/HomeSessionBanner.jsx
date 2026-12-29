import { MessageCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getSession } from "../../services/requestActivity";

export default function HomeSessionBanner({ activity, userId }) {
  const sessionId = activity.session.id;
  const [session, setSession] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    getSession(sessionId, controller.signal)
      .then(data => {
        if (!controller.signal.aborted) setSession(data);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [sessionId]);

  const details = session?.succes;
  if (details?.status !== "claimed" || ![details.asker_id, details.helper_id].some(id => String(id) === String(userId))) return null;

  return (
    <section className="card flex flex-wrap items-center justify-between gap-3 shadow-none" aria-label="Your study session">
      <div className="min-w-0">
        <h2 className="text-xs font-semibold text-highlight">Your study session</h2>
        <p className="mt-1 font-semibold wrap-anywhere" dir="auto">{details.topic}</p>
      </div>
      <Link to={"/sessions/" + sessionId} className="btn-secondary min-h-11">
        <MessageCircle size={16} aria-hidden="true" /> Open session
      </Link>
    </section>
  );
}
