import { MapPin } from "lucide-react";
import SessionMeetup from "./SessionMeetup";
import SessionActions from "./SessionActions";
import { sessionPermissions } from "../../utils/sessionPermissions";

export default function SessionProposal({
  request,
  profiles,
  userId,
  onUpdated,
}) {
  const { canAccept } = sessionPermissions(request, userId);
  return (
    <section
      className="card space-y-6 border-success-line"
      aria-label="Meetup proposal"
    >
      <div className="flex items-start gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-selected text-highlight">
          <MapPin size={22} aria-hidden="true" />
        </span>
        <div>
          <h3 className="text-lg font-semibold">
            {canAccept ? "Review your meetup proposal" : "Your meetup proposal"}
          </h3>
          <p className="mt-1 text-sm text-muted">
            {canAccept
              ? `${profiles?.helper?.name || "Your helper"} proposed a meeting spot and time. Accept or decline the plan below.`
              : "The session will start after the asker accepts this plan."}
          </p>
        </div>
      </div>
      <SessionMeetup meetup={request.meetup} pending />
      <SessionActions request={request} userId={userId} onUpdated={onUpdated} />
    </section>
  );
}
