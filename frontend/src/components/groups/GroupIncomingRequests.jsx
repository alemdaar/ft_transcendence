import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import useAuth from "../../hooks/useAuth";
import { getIncomingGroupRequests } from "../../services/incomingGroupRequests";
import Button from "../ui/Button";
import Pagination from "../ui/Pagination";
import GroupPerson from "./GroupPerson";

const pageSize = 6;
const initialResult = { requests: [], loading: true, incomplete: false, error: "" };

export default function GroupIncomingRequests({ onCountChange }) {
  const { user, loading } = useAuth();
  if (loading) {
    return <p role="status" className="text-sm text-muted">Loading your session…</p>;
  }
  if (!user) {
    return (
      <p className="text-sm text-muted">
        <Link to="/login" className="font-semibold text-highlight">Sign in</Link> to see incoming requests.
      </p>
    );
  }
  return <IncomingRequestsList key={user.id} userId={user.id} onCountChange={onCountChange} />;
}

function IncomingRequestsList({ userId, onCountChange }) {
  const { search } = useLocation();
  const [result, setResult] = useState(initialResult);
  const [revision, setRevision] = useState(0);
  const [requestedPage, setPage] = useState(1);
  const { requests, loading, incomplete, error } = result;
  const totalPages = Math.ceil(requests.length / pageSize);
  const page = Math.min(requestedPage, Math.max(1, totalPages));
  const start = (page - 1) * pageSize;

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const data = await getIncomingGroupRequests(userId, controller.signal);
        if (!controller.signal.aborted) {
          setResult({ ...data, loading: false, error: "" });
          onCountChange({ userId, count: data.incomplete ? null : data.requests.length });
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setResult({ ...initialResult, loading: false, error: error.message });
          onCountChange(null);
        }
      }
    }
    load();
    return () => controller.abort();
  }, [userId, revision, onCountChange]);

  function refresh() {
    setResult(initialResult);
    setPage(1);
    setRevision((value) => value + 1);
  }

  return (
    <section className="space-y-4 rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <h2 className="text-lg font-semibold">Incoming join requests</h2>
      {loading && <p role="status" className="text-sm text-muted">Loading join requests…</p>}
      {(error || incomplete) && (
        <div role="alert" className="space-y-3 text-sm text-danger">
          <p>{error || "Some groups could not be checked."}</p>
          <Button variant="secondary" onClick={refresh}>Try again</Button>
        </div>
      )}
      {!loading && !error && !incomplete && requests.length === 0 && (
        <p role="status" className="text-sm text-muted">No incoming join requests.</p>
      )}
      {requests.length > 0 && (
        <ul className="divide-y divide-line border-t border-line">
          {requests.slice(start, start + pageSize).map((request) => (
            <li key={`${request.group.id}:${request.id}`} className="flex flex-wrap items-center justify-between gap-3 px-2 py-3">
              <GroupPerson
                profile={request.profile}
                profileLink={{ to: `/profile/${request.userID}`, state: { groupRequestsSearch: search } }}
                date={request.requestedAt}
                dateLabel="Requested"
                showAvatar
              />
              <Link
                to={`/groups/${request.group.id}?tab=requests#join-request-${request.id}`}
                state={{ groupsSearch: search }}
                className="flex min-w-0 items-center gap-2 rounded-lg px-2 py-1 text-sm font-semibold text-highlight hover:bg-soft"
              >
                <span dir="auto" className="truncate">{request.group.name}</span>
                <ArrowUpRight size={16} className="shrink-0" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Pagination label="Incoming request pages" page={page} totalPages={totalPages} onChange={setPage} />
    </section>
  );
}
