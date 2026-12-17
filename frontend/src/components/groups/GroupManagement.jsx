import { useEffect, useId, useState } from "react";
import { useNavigate } from "react-router-dom";
import useAuth from "../../hooks/useAuth";
import useGroupMembers from "../../hooks/useGroupMembers";
import { isGroupOwner } from "../../utils/groupPeople";
import GroupMembersSection from "./GroupMembersSection";
import GroupJoinRequestsSection from "./GroupJoinRequestsSection";
import DeleteGroupModal from "./DeleteGroupModal";
import Button from "../ui/Button";
import GroupWorkspaceTabs from "./GroupWorkspaceTabs";
import GroupUpcomingPanel from "./GroupUpcomingPanel";

export default function GroupManagement({ group, onMemberCount }) {
  const { user } = useAuth();
  const { members, profilesLoaded, loading, error, reload, updateRole } =
    useGroupMembers(group.id);
  const isOwner = !error && isGroupOwner(members, user?.id);
  const [deleting, setDeleting] = useState(false);
  const navigate = useNavigate();
  const tabsId = useId();
  const [tab, setTab] = useState("members");
  const activeTab = tab === "requests" && !isOwner ? "members" : tab;

  useEffect(() => {
    if (!loading && !error) onMemberCount(members.length);
  }, [loading, error, members.length, onMemberCount]);

  return (
    <div className="space-y-8">
      <GroupWorkspaceTabs
        id={tabsId}
        value={activeTab}
        onChange={setTab}
        memberCount={loading && !members.length ? undefined : members.length}
        showRequests={isOwner && group.type === "team"}
      />
      <div
        id={`${tabsId}-members-panel`}
        role="tabpanel"
        aria-labelledby={`${tabsId}-members-tab`}
        hidden={activeTab !== "members"}
      >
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
      </div>
      {isOwner && group.type === "team" && (
        <div
          id={`${tabsId}-requests-panel`}
          role="tabpanel"
          aria-labelledby={`${tabsId}-requests-tab`}
          hidden={activeTab !== "requests"}
        >
          <GroupJoinRequestsSection groupId={group.id} onApproved={reload} />
        </div>
      )}
      {["announcements", "chat", "resources"].includes(activeTab) && (
        <div
          id={`${tabsId}-${activeTab}-panel`}
          role="tabpanel"
          aria-labelledby={`${tabsId}-${activeTab}-tab`}
        >
          <GroupUpcomingPanel feature={activeTab} />
        </div>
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
