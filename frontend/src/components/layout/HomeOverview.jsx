import { ArrowRight, CalendarDays, ChevronRight, FileText, MapPin, Monitor, UsersRound } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import ProfileProgress from "../auth/ProfileProgress";
import RequestDetailsModal from "../study-requests/RequestDetailsModal";
import HomeSessionBanner from "./HomeSessionBanner";

const myRequests = "/study-request?tab=activity";
const myClaims = myRequests + "&scope=iclaimed";
const requestDate = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const accents = [
  "bg-teal-100 text-teal-800 dark:bg-teal-500/20 dark:text-teal-300",
  "bg-violet-100 text-violet-800 dark:bg-violet-500/20 dark:text-violet-300",
  "badge-online",
];

function RecentRequestRow({ request, index, onDetails }) {
  const date = new Date(request.created_at);
  const hasDate = request.created_at && !Number.isNaN(date.getTime());
  const place = request.mode === "online" ? "Online" : request.campus || (request.mode === "insite" ? "On site" : null);
  const Icon = request.mode === "online" ? Monitor : request.mode === "insite" ? UsersRound : FileText;
  const className = "flex min-h-18 w-full min-w-0 items-center gap-3 rounded-lg px-1 py-3 text-start transition-colors hover:bg-soft sm:gap-4";
  const content = (
    <>
      <span className={"grid size-11 shrink-0 place-items-center rounded-xl sm:size-13 " + accents[index]}>
        <Icon size={22} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold wrap-anywhere sm:text-base" dir="auto">{request.topic}</span>
        <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted sm:text-sm">
          {hasDate && (
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays size={14} aria-hidden="true" />
              <time dateTime={request.created_at}>{requestDate.format(date)}</time>
            </span>
          )}
          {place && <span className="inline-flex items-center gap-1.5"><MapPin size={14} aria-hidden="true" /><bdi>{place}</bdi></span>}
        </span>
      </span>
      <ChevronRight size={18} className="shrink-0 text-muted rtl:rotate-180" aria-hidden="true" />
    </>
  );
  const sessionId = ["pending", "claimed"].includes(request.status) && request.session?.id;

  return (
    <li>
      {sessionId
        ? <Link to={"/sessions/" + sessionId} className={className}>{content}</Link>
        : <button type="button" className={className} onClick={() => onDetails(request)}>{content}</button>}
    </li>
  );
}

export default function HomeOverview({ userId, overview, studyProgress }) {
  const { mine, claimed, loading } = overview;
  const [selected, setSelected] = useState(null);
  const requests = [...new Map(
    [...(mine || []), ...(claimed || [])].map(request => [request.id, request]),
  ).values()];
  const recent = requests.sort((first, second) =>
    (Date.parse(second.created_at) || 0) - (Date.parse(first.created_at) || 0)
    || Number(second.id) - Number(first.id)
  ).slice(0, 3);
  const active = requests.filter(request => request.status === "claimed" && request.session?.id)
    .sort((first, second) => (Date.parse(second.updated_at) || 0) - (Date.parse(first.updated_at) || 0))[0];

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:gap-6">
        <section className="card space-y-2 p-4 shadow-none lg:p-6" aria-labelledby="home-activity-title">
          <div className="flex items-center justify-between gap-3">
            <h2 id="home-activity-title" className="text-xl font-bold tracking-tight sm:text-2xl">Recent requests</h2>
            <Link to={myRequests} title={mine ? `${mine.length} study requests` : undefined} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 text-sm font-semibold text-highlight hover:underline">
              View all <ArrowRight size={16} aria-hidden="true" className="rtl:rotate-180" />
            </Link>
          </div>
          {loading ? (
            <div role="status" className="space-y-3 border-t border-line py-4">
              <span className="sr-only">Loading recent requests…</span>
              {[0, 1, 2].map(row => <div key={row} className="h-11 rounded-lg bg-soft motion-safe:animate-pulse" />)}
            </div>
          ) : recent.length ? (
            <ul className="divide-y divide-line border-t border-line">
              {recent.map((request, index) => <RecentRequestRow key={request.id} request={request} index={index} onDetails={setSelected} />)}
            </ul>
          ) : (
            <p role="status" className="border-t border-line py-5 text-sm text-muted">
              {mine === null && claimed === null ? "Recent requests are unavailable right now." : "No recent study requests yet."}
            </p>
          )}
          <div className="flex flex-wrap gap-x-4 border-t border-line pt-1 text-xs font-semibold text-muted">
            <Link to={myClaims} className="inline-flex min-h-11 items-center gap-1.5 hover:text-highlight">
              My claims {claimed && <span className="rounded-full bg-soft px-1.5 text-muted">{claimed.length}</span>}
            </Link>
          </div>
        </section>
        <ProfileProgress {...studyProgress} dashboard />
      </div>
      {active && !recent.includes(active) && (
        <HomeSessionBanner key={active.session.id} activity={active} userId={userId} />
      )}
      {selected && <RequestDetailsModal request={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
