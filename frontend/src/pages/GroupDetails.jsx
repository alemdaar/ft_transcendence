import { Link, useLocation, useOutletContext, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import useGroupDetails from "../hooks/useGroupDetails";
import GroupManagement from "../components/groups/GroupManagement";
import Button from "../components/ui/Button";

export default function GroupDetails() {
  const { id } = useParams();
  const { state } = useLocation();
  const { headerControls } = useOutletContext() ?? {};
  const groupsSearch = typeof state?.groupsSearch === "string" ? state.groupsSearch : "?view=mine";
  const backTo = { pathname: "/groups", search: groupsSearch };
  const backLabel = new URLSearchParams(groupsSearch).get("view") === "incoming"
    ? "Back to Incoming Requests"
    : "Back to My Groups";
  const { group, loading, error, retry, updateMemberCount } = useGroupDetails(id);

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Link to={backTo} className="inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-semibold text-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-highlight">
          <ArrowLeft size={18} className="shrink-0 rtl:rotate-180" aria-hidden="true" />
          {backLabel}
        </Link>
        {headerControls}
      </div>
      {loading && (
        <p role="status" className="py-12 text-center text-muted">
          Loading group…
        </p>
      )}
      {error && (
        <div role="alert">
          <p className="mb-4 text-sm text-danger">{error}</p>
          <Button variant="secondary" onClick={retry}>
            Try again
          </Button>
        </div>
      )}
      {group && (
        <GroupManagement key={group.id} group={group} onMemberCount={updateMemberCount} backTo={backTo} />
      )}
    </div>
  );
}
