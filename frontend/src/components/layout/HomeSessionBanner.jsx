import { MessageCircle } from "lucide-react";
import { Link } from "react-router-dom";

export default function HomeSessionBanner({ activity }) {
  const sessionId = activity.session?.id;
  if (activity.status !== "claimed" || !/^[1-9]\d*$/.test(sessionId) || Number(sessionId) > 2147483647) return null;

  return (
    <section className="card flex flex-wrap items-center justify-between gap-3 shadow-none" aria-label="Your study session">
      <div className="min-w-0">
        <h2 className="text-xs font-semibold text-highlight">Your study session</h2>
        <p className="mt-1 font-semibold wrap-anywhere" dir="auto">{activity.topic}</p>
      </div>
      <Link to={"/sessions/" + sessionId} className="btn-secondary min-h-11">
        <MessageCircle size={16} aria-hidden="true" /> Open session
      </Link>
    </section>
  );
}
