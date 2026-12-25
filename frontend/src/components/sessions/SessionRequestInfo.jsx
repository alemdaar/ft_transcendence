import { Check, CircleCheck, Clock, Globe, MapPin } from "lucide-react";

const statuses = {
  open: { label: "Open", style: "badge-open", icon: Clock },
  pending: { label: "Pending", style: "badge-team", icon: Clock },
  claimed: { label: "Claimed", style: "badge-open", icon: Check },
  completed: { label: "Completed", style: "bg-soft text-muted", icon: CircleCheck },
};

export default function SessionRequestInfo({ request }) {
  const { label, style, icon: StatusIcon } = statuses[request.status] || {
    label: request.status || "Unknown status", style: "bg-soft text-muted", icon: Clock,
  };
  const isOnSite = request.mode === "insite";
  const ModeIcon = isOnSite ? MapPin : Globe;

  return (
    <section className="space-y-4" aria-labelledby="session-topic">
      <div className="flex flex-wrap gap-2">
        <span className={`badge ${style}`}>
          <StatusIcon size={13} aria-hidden="true" />
          {label}
        </span>
        <span className={`badge ${isOnSite ? "badge-open" : "badge-online"}`}>
          <ModeIcon size={13} aria-hidden="true" />
          {isOnSite ? "On site" : "Online"}
        </span>
        {request.campus && (
          <span className="badge badge-campus">
            <MapPin size={13} aria-hidden="true" />
            {request.campus}
          </span>
        )}
      </div>
      <h2 id="session-topic" className="break-words text-2xl font-bold">{request.topic}</h2>
      <p className="whitespace-pre-wrap break-words text-sm leading-7 text-muted">{request.description}</p>
    </section>
  );
}
