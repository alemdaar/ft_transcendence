import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import useGroupDetails from "../hooks/useGroupDetails";
import GroupInfo from "../components/groups/GroupInfo";
import GroupManagement from "../components/groups/GroupManagement";
import Button from "../components/ui/Button";

export default function GroupDetails() {
  const { id } = useParams();
  const { group, loading, error, retry, updateMemberCount } = useGroupDetails(id);

  return (
    <div className="space-y-8">
      <Link
        to="/groups"
        state={{ view: "mine" }}
        className="inline-flex items-center gap-2 text-sm font-medium text-muted hover:text-fg"
      >
        <ArrowLeft size={18} />
        Back to My Groups
      </Link>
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
        <>
          <GroupInfo group={group} />
          <GroupManagement key={group.id} group={group} onMemberCount={updateMemberCount} />
        </>
      )}
    </div>
  );
}
