import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { RefreshCw } from "lucide-react";
import useRequestActivity from "../../hooks/useRequestActivity";
import useStudyUserId from "../../hooks/useStudyUserId";
import usePendingStudyProposals from "../../hooks/usePendingStudyProposals";
import RequestStatusFilters from "./RequestStatusFilters";
import RequestActivityList from "./RequestActivityList";
import EditRequestModal from "./EditRequestModal";
import DeleteRequestModal from "./DeleteRequestModal";
import Button from "../ui/Button";

const activityStatuses = {
  mine: ["open", "claimed", "completed"],
  iclaimed: ["pending", "claimed"],
};

export default function MyRequestActivity() {
  const [params, setParams] = useSearchParams();
  const scope = params.get("scope") === "iclaimed" ? "iclaimed" : "mine";
  const selected = params.get("status");
  const status = activityStatuses[scope].includes(selected) ? selected : scope === "mine" ? "open" : "claimed";
  function setStatus(value) {
    setParams(current => {
      const next = new URLSearchParams(current);
      next.set("status", value);
      return next;
    }, { replace: true });
  }
  function setScope(value) {
    if (value === scope) return;
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.set("tab", "activity");
      next.delete("status");
      if (value === "iclaimed") next.set("scope", value);
      else next.delete("scope");
      return next;
    });
  }
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const userId = useStudyUserId();
  const { requests, loading, error, reload, removeRequest, updateRequest } = useRequestActivity(scope);
  const pendingSelected = scope === "iclaimed" && status === "pending";
  const proposals = usePendingStudyProposals(pendingSelected && !loading && !error, userId, requests);
  const visibleRequests = pendingSelected
    ? proposals.pending
    : requests.filter(request => request.status === status ||
      (scope === "mine" && status === "open" && request.status === "pending"));

  function saved(request) {
    updateRequest(request);
    setEditing(null);
  }
  function deleted(id) {
    removeRequest(id);
    setDeleting(null);
  }
  return (
    <section className="space-y-5" aria-label="My request activity">
      <div role="group" aria-label="Activity type" className="flex flex-wrap gap-2">
        <Button
          variant={scope === "mine" ? "primary" : "secondary"}
          onClick={() => setScope("mine")}
        >
          My Requests
        </Button>
        <Button
          variant={scope === "iclaimed" ? "primary" : "secondary"}
          onClick={() => setScope("iclaimed")}
        >
          Requests I Claimed
        </Button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <RequestStatusFilters statuses={activityStatuses[scope]} status={status} onChange={setStatus} />
        <Button variant="secondary" onClick={reload} disabled={loading || Boolean(pendingSelected && proposals.loading)} aria-label="Refresh activity" title="Refresh activity">
          <RefreshCw size={17} aria-hidden="true" />
        </Button>
      </div>
      <RequestActivityList
        requests={visibleRequests}
        loading={loading || (pendingSelected && proposals.loading)}
        error={error || (pendingSelected ? proposals.error : "")}
        scope={scope}
        status={status}
        onRetry={reload}
        onEdit={setEditing}
        onDelete={setDeleting}
      />
      {editing && (
        <EditRequestModal
          key={editing.id}
          request={editing}
          onClose={() => setEditing(null)}
          onSaved={saved}
        />
      )}
      {deleting && (
        <DeleteRequestModal
          request={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={deleted}
        />
      )}
    </section>
  );
}
