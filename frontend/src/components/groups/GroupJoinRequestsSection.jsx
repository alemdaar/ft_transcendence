import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { RefreshCw, UserPlus } from "lucide-react";
import Button from "../ui/Button";
import SuccessNotice from "../ui/SuccessNotice";
import GroupPerson from "./GroupPerson";
import {
  approveGroupJoinRequest,
  rejectGroupJoinRequest,
} from "../../services/groupPeople";

export default function GroupJoinRequestsSection({ groupId, groupsSearch, onApproved, joinRequests, checkingMembers, teamFull }) {
  const { hash } = useLocation();
  const { requests, loading, error, reload, removeRequest } =
    joinRequests;
  const [busy, setBusy] = useState(null);
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState(null);
  const locked = useRef(false);

  useEffect(() => {
    if (loading || !hash.startsWith("#join-request-")) return;
    document.getElementById(hash.slice(1))?.scrollIntoView({ block: "nearest" });
  }, [hash, loading, requests]);

  async function decide(requestId, approve) {
    if (locked.current || (approve && (checkingMembers || teamFull))) return;
    locked.current = true;
    setBusy({ requestId, approve });
    setActionError("");
    setNotice(null);
    try {
      const result = await (
        approve ? approveGroupJoinRequest : rejectGroupJoinRequest
      )(groupId, requestId);
      removeRequest(requestId);
      setNotice({
        variant: approve ? "success" : "warning",
        message: result.message ||
          (approve
            ? "Join request approved successfully. User is now a member."
            : "Join request rejected."),
      });
      if (approve) onApproved();
    } catch (error) {
      setActionError(error.message);
    } finally {
      locked.current = false;
      setBusy(null);
    }
  }

  return (
    <section aria-labelledby="group-join-requests-title" className="space-y-4 rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <h3
          id="group-join-requests-title"
          className="flex items-center gap-2 text-lg font-semibold"
        >
          <UserPlus size={20} />
          Pending join requests ({requests.length})
        </h3>
        {!error && (
          <Button
            variant="secondary"
            className="size-11 shrink-0 p-0"
            aria-label="Refresh requests"
            title="Refresh requests"
            disabled={loading || busy !== null}
            onClick={reload}
          >
            <RefreshCw size={18} aria-hidden="true" />
          </Button>
        )}
      </div>
      {notice && (
        <SuccessNotice message={notice.message} variant={notice.variant} onDismiss={() => setNotice(null)} />
      )}
      {(error || actionError) && (
        <div
          role="alert"
          className="space-y-3 rounded-xl border border-danger-line bg-danger-soft p-3 text-sm text-danger"
        >
          <p>{error || actionError}</p>
          {error && <Button variant="secondary" onClick={reload}>Try again</Button>}
        </div>
      )}
      {loading && (
        <p role="status" className="text-sm text-muted">
          Loading join requests…
        </p>
      )}
      {!loading && !error && !requests.length && (
        <p className="text-sm text-muted">No pending join requests.</p>
      )}
      {teamFull && !loading && !error && requests.length > 0 && (
        <p role="status" className="text-sm text-muted">This team is full. You can approve requests when a spot opens.</p>
      )}
      <ul className="divide-y divide-line">
        {requests.map((request) => (
          <li
            key={request.id}
            id={`join-request-${request.id}`}
            className="flex scroll-mt-20 flex-wrap items-center justify-between gap-4 py-4 target:rounded-lg target:bg-selected target:px-3"
          >
            <GroupPerson
              profile={request.profile}
              profileLink={{
                to: `/profile/${request.userID}`,
                state: { groupId, groupsSearch, groupJoinRequestId: request.id },
              }}
              showAvatar
              date={request.requestedAt}
              dateLabel="Requested"
            />
            <div className="flex gap-2">
              <Button
                disabled={loading || busy !== null || checkingMembers || teamFull}
                onClick={() => decide(request.id, true)}
                aria-label={"Approve request " + request.id}
              >
                {busy?.requestId === request.id && busy.approve ? "Approving…" : "Approve"}
              </Button>
              <Button
                variant="danger"
                disabled={loading || busy !== null}
                onClick={() => decide(request.id, false)}
                aria-label={"Reject request " + request.id}
              >
                {busy?.requestId === request.id && !busy.approve ? "Rejecting…" : "Reject"}
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
