import { Clock, MapPin, Monitor } from "lucide-react";
import CardDescription from "../ui/CardDescription";

export default function StudyRequestCard({ request, children }) {
  return (
    <article className="flex h-full min-w-0 flex-col rounded-2xl border border-line bg-surface p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap gap-2">
        <span
          className={`badge ${request.status === "open" ? "badge-open" : request.status === "pending" ? "badge-team" : "bg-soft text-muted"}`}
        >
          <Clock size={13} aria-hidden="true" />
          {request.status
            ? request.status.charAt(0).toUpperCase() + request.status.slice(1)
            : "Unknown status"}
        </span>
        <span
          className={`badge ${request.mode === "online" ? "badge-online" : "badge-open"}`}
        >
          <Monitor size={13} aria-hidden="true" />
          {request.mode === "online"
            ? "Online"
            : request.mode === "insite"
              ? "On site"
              : request.mode}
        </span>
        {request.campus && (
          <span className="badge badge-campus">
            <MapPin size={13} aria-hidden="true" />
            {request.campus}
          </span>
        )}
      </div>
      <h4 className="truncate h-7 break-words text-lg font-semibold leading-7">
        {request.topic}
      </h4>
      <CardDescription>{request.description}</CardDescription>
      {children}
    </article>
  );
}
