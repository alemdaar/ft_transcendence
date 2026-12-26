import { Link } from "react-router-dom";
import { Hand, Users, BookOpen, ArrowRight, Clock3 } from "lucide-react";
import useHomeOverview from "../../hooks/useHomeOverview";

export default function HomeOverview({ userId }) {
  const { mine, claimed, groupCount, loading } = useHomeOverview(userId);
  const items = [
    {
      label: "My requests",
      count: mine?.length,
      icon: Hand,
      to: "/study-request?tab=activity",
    },
    {
      label: "Requests I claimed",
      count: claimed?.length,
      icon: Users,
      to: "/study-request?tab=activity&scope=iclaimed",
    },
    {
      label: "My groups",
      count: groupCount,
      icon: BookOpen,
      to: "/groups",
      state: { view: "mine" },
    },
  ];
  const recent = [
    ...new Map(
      [...(mine || []), ...(claimed || [])].map((request) => [
        request.id,
        request,
      ]),
    ).values(),
  ]
    .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at))
    .slice(0, 4);
  return (
    <div className="space-y-6">
      <section aria-label="Your overview" className="grid gap-3 sm:grid-cols-3">
        {items.map(({ label, count, icon: Icon, to, state }) => (
          <Link
            key={label}
            to={to}
            state={state}
            className="card flex items-center gap-4 transition hover:border-highlight"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-selected text-highlight">
              <Icon size={21} />
            </span>
            <div>
              <p className="text-2xl font-bold">
                {loading || count == null ? "—" : count}
              </p>
              <p className="text-xs text-muted">{label}</p>
              {!loading && count == null && (
                <p className="mt-1 text-xs text-muted">Unavailable right now</p>
              )}
            </div>
          </Link>
        ))}
      </section>
      <section className="card" aria-labelledby="home-activity-title">
        <div className="mb-5 flex items-center justify-between gap-3">
          <h3 id="home-activity-title" className="font-semibold">
            Your study activity
          </h3>
          <Link
            to="/study-request?tab=activity"
            className="inline-flex items-center gap-1 text-xs font-semibold text-highlight"
          >
            View all <ArrowRight size={14} />
          </Link>
        </div>
        {loading && (
          <p role="status" className="py-6 text-sm text-muted">
            Loading your activity…
          </p>
        )}
        {!loading && !recent.length && (
          <div className="py-6 text-center">
            <Clock3 className="mx-auto mb-3 text-muted" size={28} />
            <p className="text-sm font-medium">
              {mine === null && claimed === null
                ? "Activity is unavailable right now"
                : "Your next study session starts here"}
            </p>
            <p className="mt-2 text-sm text-muted">
              Visit Study Requests to ask for help or find someone to help.
            </p>
          </div>
        )}
        <ul className="divide-y divide-line">
          {recent.map((request) => (
            <li key={request.id}>
              <Link
                className="flex items-center justify-between gap-4 py-3"
                to={
                  request.session?.id && ["pending", "claimed"].includes(request.status)
                    ? "/sessions/" + request.session.id
                    : "/study-request?tab=activity"
                }
              >
                <span className="min-w-0 truncate text-sm font-medium">
                  {request.topic}
                </span>
                <span className="badge shrink-0 bg-soft text-muted">
                  {request.status}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
