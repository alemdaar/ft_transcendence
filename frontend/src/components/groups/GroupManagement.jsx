import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import useAuth from "../../hooks/useAuth";
import useGroupMembers from "../../hooks/useGroupMembers";
import { isGroupOwner } from "../../utils/groupPeople";
import GroupMembersSection from "./GroupMembersSection";
import GroupJoinRequestsSection from "./GroupJoinRequestsSection";
import DeleteGroupModal from "./DeleteGroupModal";
import Button from "../ui/Button";

export default function GroupManagement({ group, onMemberCount }) {
  const { user } = useAuth();
  const { members, profilesLoaded, loading, error, reload, updateRole } =
    useGroupMembers(group.id);
  const isOwner = !error && isGroupOwner(members, user?.id);
  const [deleting, setDeleting] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && !error) onMemberCount(members.length);
  }, [loading, error, members.length, onMemberCount]);

  return (
    <div className="space-y-8">
      <GroupMembersSection
        groupId={group.id}
        members={members}
        profilesLoaded={profilesLoaded}
        loading={loading}
        error={error}
        isOwner={isOwner}
        onReload={reload}
        onRoleChanged={updateRole}
      />
      {isOwner && group.type === "team" && (
        <GroupJoinRequestsSection groupId={group.id} onApproved={reload} />
      )}
      {isOwner && (
        <div className="border-t border-line pt-6">
          <Button
            variant="danger"
            disabled={loading}
            onClick={() => setDeleting(true)}
          >
            Delete group
          </Button>
        </div>
      )}
      {isOwner && deleting && (
        <DeleteGroupModal
          group={group}
          onClose={() => setDeleting(false)}
          onDeleted={(message) =>
            navigate("/groups", {
              replace: true,
              state: { view: "mine", notice: message },
            })
          }
        />
      )}
    </div>
  );
}
