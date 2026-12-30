import CardDescription from "../ui/CardDescription";
import RequestPostedTime from "./RequestPostedTime";
import { StudyRequestCampusBadge, StudyRequestModeBadge, StudyRequestStatusBadge } from "./StudyRequestBadges";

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
