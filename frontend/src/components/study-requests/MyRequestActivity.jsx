import { useState } from "react";
import useRequestActivity from "../../hooks/useRequestActivity";
import useStudyRequestFilters from "../../hooks/useStudyRequestFilters";
import RequestStatusFilters from "./RequestStatusFilters";
import RequestActivityList from "./RequestActivityList";
import EditRequestModal from "./EditRequestModal";
import DeleteRequestModal from "./DeleteRequestModal";
import StudyRequestFilters from "./StudyRequestFilters";

const activityStatuses = {
  mine: ["open", "pending", "claimed", "completed"],
  iclaimed: ["pending", "claimed"],
};

export default function MyRequestActivity({ scope }) {
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const { requests, loading, error, reload, removeRequest, updateRequest } = useRequestActivity(scope);
  const { params, search, campus, campuses, sort, matchingRequests, changeFilter, clearFilters } = useStudyRequestFilters(requests);
  const statuses = activityStatuses[scope];
  const selected = params.get("status");
  const status = statuses.includes(selected) ? selected : scope === "mine" ? "open" : "claimed";
  const visibleRequests = matchingRequests.filter(request => request.status === status);
  const filtered = Boolean(search.trim() || campus);

  function saved(request) {
    updateRequest(request);
    setEditing(null);
  }
  function deleted(id) {
    removeRequest(id);
    setDeleting(null);
  }
  return (
    <section className="space-y-4" aria-label={scope === "mine" ? "Requests you posted" : "Requests you claimed"}>
      <RequestStatusFilters statuses={statuses} status={status} onChange={value => changeFilter("status", value)} />
      <StudyRequestFilters
        search={search}
        campus={campus}
        campuses={campuses}
        sort={sort}
        onSearchChange={value => changeFilter("search", value)}
        onCampusChange={value => changeFilter("campus", value)}
        onSortChange={value => changeFilter("sort", value)}
      />
      <RequestActivityList
        key={JSON.stringify([scope, status, sort, search, campus])}
        requests={visibleRequests}
        loading={loading}
        error={error}
        scope={scope}
        status={status}
        sort={sort}
        onRetry={reload}
        onClearFilters={filtered ? () => clearFilters() : undefined}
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
