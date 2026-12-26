import { useState } from "react";
import CardDescription from "../ui/CardDescription";
import { StudyRequestCampusBadge, StudyRequestModeBadge, StudyRequestStatusBadge } from "./StudyRequestBadges";

function RequestPostedTime({ date }) {
  const [now] = useState(() => Date.now());
  const timestamp = Date.parse(date);
  if (!Number.isFinite(timestamp)) return null;

  const minutes = Math.max(0, Math.floor((now - timestamp) / 60000));
  const format = new Intl.RelativeTimeFormat(undefined, { numeric: "auto", style: "short" });
  let label = "Just now";
  if (minutes >= 1440) label = format.format(-Math.floor(minutes / 1440), "day");
  else if (minutes >= 60) label = format.format(-Math.floor(minutes / 60), "hour");
  else if (minutes > 0) label = format.format(-minutes, "minute");

  return (
    <time dateTime={date} title={new Date(timestamp).toLocaleString()} className="text-xs text-muted">
      {label}
    </time>
  );
}

export default function StudyRequestCard({ request, management, expandDescription = true, children }) {
  return (
    <article className="min-w-0 space-y-2.5 rounded-2xl border border-line bg-surface p-4 shadow-sm sm:p-5">
      <div className="flex min-h-6 flex-wrap items-center justify-between gap-2">
        <StudyRequestStatusBadge status={request.status} />
        <div className="ms-auto flex items-center gap-2">
          <RequestPostedTime date={request.created_at} />
          {management}
        </div>
      </div>
      <h3 dir="auto" className="text-[17px] leading-snug font-semibold tracking-tight [overflow-wrap:anywhere] sm:text-lg">
        {request.topic}
      </h3>
      <CardDescription expandable={expandDescription}>{request.description}</CardDescription>
      {(request.mode || request.campus) && (
        <div className="flex flex-wrap items-center gap-2">
          <StudyRequestModeBadge mode={request.mode} />
          <StudyRequestCampusBadge campus={request.campus} />
        </div>
      )}
      {children && <div className="mt-3 border-t border-line pt-3">{children}</div>}
    </article>
  );
}
