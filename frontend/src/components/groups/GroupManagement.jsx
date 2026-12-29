import { useEffect, useId, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Ellipsis, Trash2 } from "lucide-react";
import useAuth from "../../hooks/useAuth";
import useGroupJoinRequests from "../../hooks/useGroupJoinRequests";
import useGroupMembers from "../../hooks/useGroupMembers";
import { isGroupOwner } from "../../utils/groupPeople";
import GroupMembersSection from "./GroupMembersSection";
import GroupJoinRequestsSection from "./GroupJoinRequestsSection";
import DeleteGroupModal from "./DeleteGroupModal";
import Button from "../ui/Button";
import GroupWorkspaceTabs from "./GroupWorkspaceTabs";
import GroupInfo from "./GroupInfo";

export default function GroupManagement({ group, onMemberCount, backTo }) {
  const { user, loading: authLoading } = useAuth();
  const { members, profilesLoaded, loading, error, reload, updateRole, removeMember } =
    useGroupMembers(group.id);
  const isOwner = !error && isGroupOwner(members, user?.id);
  const canReviewRequests = isOwner && group.type === "team";
  const loadingPermissions = authLoading || (loading && members.length === 0);
  const joinRequests = useGroupJoinRequests(canReviewRequests ? group.id : null);
  const requestCount = joinRequests.loading || joinRequests.error ? 0 : joinRequests.requests.length;
  const [deleting, setDeleting] = useState(false);
  const { state } = useLocation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tabsId = useId();
  const activeTab = canReviewRequests && params.get("tab") === "requests" ? "requests" : "members";

  useEffect(() => {
    if (!loading && !error) onMemberCount(members.length);
  }, [loading, error, members.length, onMemberCount]);

  function changeTab(tab) {
    if (tab === activeTab) return;
    const next = new URLSearchParams(params);
    if (tab === "requests") next.set("tab", "requests");
    else {
      next.delete("tab");
      reload();
    }
    setParams(next, { replace: true, state });
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      <section aria-labelledby="group-name" className="min-w-0 rounded-2xl border border-line bg-surface shadow-sm">
        <GroupInfo group={group}>
          {isOwner && (
            <details className="relative"
              onKeyDown={(event) => {
                if (event.key !== "Escape" || !event.currentTarget.open) return;
                event.currentTarget.open = false;
                event.currentTarget.querySelector("summary").focus();
              }}>
              <summary aria-label="Group actions" className="btn-secondary size-11 cursor-pointer list-none p-0 [&::-webkit-details-marker]:hidden">
                <Ellipsis size={20} aria-hidden="true" />
              </summary>
              <div className="absolute end-0 top-full z-20 mt-2 w-44 rounded-xl border border-line bg-surface p-1 shadow-lg">
                <Button variant="ghost" className="w-full justify-start text-danger" disabled={loading}
                  onClick={(event) => {
                    event.currentTarget.closest("details").open = false;
                    setDeleting(true);
                  }}>
                  <Trash2 size={16} aria-hidden="true" /> Delete group
                </Button>
              </div>
            </details>
          )}
        </GroupInfo>
        {loadingPermissions ? (
          <div aria-hidden="true" className="min-h-16 border-t border-line md:min-h-[52px]" />
        ) : (
          <GroupWorkspaceTabs
            id={tabsId}
            value={activeTab}
            onChange={changeTab}
            showRequests={canReviewRequests}
            requestCount={requestCount}
          />
        )}
      </section>
      <div
        id={`${tabsId}-members-panel`}
        role="tabpanel"
        aria-labelledby={`${tabsId}-members-tab`}
        hidden={activeTab !== "members"}
      >
        <GroupMembersSection
          groupId={group.id}
          groupsSearch={backTo.search}
          members={members}
          profilesLoaded={profilesLoaded}
          loading={loading}
          error={error}
          isOwner={isOwner}
          currentUser={user}
          onReload={reload}
          onRoleChanged={updateRole}
          onMemberRemoved={removeMember}
          onLeft={() => navigate("/groups?view=mine", {
            replace: true,
            state: { notice: "You left the group." },
          })}
        />
      </div>
      {canReviewRequests && (
        <div
          id={`${tabsId}-requests-panel`}
          role="tabpanel"
          aria-labelledby={`${tabsId}-requests-tab`}
          hidden={activeTab !== "requests"}
        >
          <GroupJoinRequestsSection groupId={group.id} groupsSearch={backTo.search} onApproved={reload} joinRequests={joinRequests} />
        </div>
      )}
      {isOwner && deleting && (
        <DeleteGroupModal
          group={group}
          onClose={() => setDeleting(false)}
          onDeleted={(message) =>
            navigate(backTo, {
              replace: true,
              state: { view: "mine", notice: message },
            })
          }
        />
      )}
    </div>
  );
}
