import { useRef, useState } from "react";
import { UserPlus } from "lucide-react";
import Button from "../ui/Button";
import SuccessNotice from "../ui/SuccessNotice";
import GroupPerson from "./GroupPerson";
import useGroupJoinRequests from "../../hooks/useGroupJoinRequests";
import {
  approveGroupJoinRequest,
  rejectGroupJoinRequest,
} from "../../services/groupPeople";

export default function GroupJoinRequestsSection({ groupId, onApproved }) {
  const { requests, profilesLoaded, loading, error, reload, removeRequest } =
    useGroupJoinRequests(groupId);
  const [busy, setBusy] = useState(null);
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const locked = useRef(false);

  async function decide(requestId, approve) {
    if (locked.current) return;
    locked.current = true;
    setBusy(requestId);
    setActionError("");
    setNotice("");
    try {
      const result = await (
        approve ? approveGroupJoinRequest : rejectGroupJoinRequest
      )(groupId, requestId);
      removeRequest(requestId);
      setNotice(
        result.message ||
          (approve
            ? "Join request approved successfully. User is now a member."
            : "Join request rejected."),
      );
      if (approve) onApproved();
    } catch (error) {
      setActionError(error.message);
    } finally {
      locked.current = false;
      setBusy(null);
    }
  }

  return (
    <section
      aria-labelledby="group-join-requests-title"
      className="space-y-4 border-t border-line pt-6"
    >
      <div className="flex items-center justify-between gap-3">
        <h3
          id="group-join-requests-title"
          className="flex items-center gap-2 text-lg font-semibold"
        >
          <UserPlus size={20} />
          Pending join requests ({requests.length})
        </h3>
        <Button
          variant="ghost"
          disabled={loading || busy !== null}
          onClick={reload}
        >
          Refresh requests
        </Button>
      </div>
      {notice && (
        <SuccessNotice message={notice} onDismiss={() => setNotice("")} />
      )}
      {(error || actionError) && (
        <p
          role="alert"
          className="rounded-xl border border-danger-line bg-danger-soft p-3 text-sm text-danger"
        >
          {error || actionError}
        </p>
      )}
      {loading && (
        <p role="status" className="text-sm text-muted">
          Loading join requests…
        </p>
      )}
      {!loading && !error && !profilesLoaded && (
        <p className="text-sm text-muted">
          Some requester profiles are unavailable. You can still review their
          requests.
        </p>
      )}
      {!loading && !error && !requests.length && (
        <p className="text-sm text-muted">No pending join requests.</p>
      )}
      <ul className="divide-y divide-line">
        {requests.map((request) => (
          <li
            key={request.id}
            className="flex flex-wrap items-center justify-between gap-4 py-4"
          >
            <GroupPerson
              profile={request.profile}
              userId={request.userID}
              date={request.requestedAt}
              dateLabel="Requested"
            />
            <div className="flex gap-2">
              <Button
                disabled={loading || busy !== null}
                onClick={() => decide(request.id, true)}
                aria-label={"Approve request " + request.id}
              >
                {busy === request.id ? "Saving…" : "Approve"}
              </Button>
              <Button
                variant="danger"
                disabled={loading || busy !== null}
                onClick={() => decide(request.id, false)}
                aria-label={"Reject request " + request.id}
              >
                Reject
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
