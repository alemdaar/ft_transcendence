import { StudyRequestCampusBadge, StudyRequestModeBadge, StudyRequestStatusBadge } from "../study-requests/StudyRequestBadges";

export default function SessionRequestInfo({ request }) {
  return (
    <section className="space-y-4" aria-labelledby="session-topic">
      <div className="flex flex-wrap items-center gap-2">
        <StudyRequestStatusBadge status={request.status} />
        <StudyRequestModeBadge mode={request.mode} />
        <StudyRequestCampusBadge campus={request.campus} />
      </div>
      <h2 id="session-topic" className="break-words text-2xl font-bold">{request.topic}</h2>
      <p className="whitespace-pre-wrap break-words text-sm leading-7 text-muted">{request.description}</p>
    </section>
  );
}
