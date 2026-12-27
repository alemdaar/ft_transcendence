import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import GroupActions from "./GroupActions";
import { GroupCampusBadge, GroupRoleBadge, GroupTypeBadge } from "./GroupBadges";
import { ArrowUpRight, Users } from "lucide-react";
import useAuth from "../../hooks/useAuth";
import { getGroupMemberRole } from "../../services/groupPeople";
import CardDescription from "../ui/CardDescription";

function MyGroupRole({ groupId }) {
  const { user } = useAuth();
  const userId = user?.id;
  const [membership, setMembership] = useState(null);

  useEffect(() => {
    if (userId == null) return;
    const controller = new AbortController();

    async function loadRole() {
      let role = null;
      try {
        role = await getGroupMemberRole(groupId, userId, controller.signal);
      } catch {
        // The card remains available when the membership request fails.
      }
      if (!controller.signal.aborted) setMembership({ groupId, userId, role });
    }

    loadRole();
    return () => controller.abort();
  }, [groupId, userId]);

  if (!membership || membership.groupId !== groupId || membership.userId !== userId) return null;
  return membership.role
    ? <GroupRoleBadge role={membership.role} />
    : <span className="badge bg-soft text-muted">Role unavailable</span>;
}

export default function GroupCard({
  group,
  scope,
  onChanged,
}) {
  const { search } = useLocation();
  const isMember = scope === "mine";
  const members = group._count?.members ?? 0;
  const memberCount = group.memberLimit == null ? members : `${members} / ${group.memberLimit}`;
  const memberLabel = group.memberLimit == null && members === 1 ? "member" : "members";

  return (
    <article
      className={`relative isolate flex min-w-0 flex-col rounded-2xl border border-line bg-surface p-4 sm:p-5 ${isMember ? "transition-colors hover:border-highlight" : ""}`}
    >
      {isMember && (
        <Link
          to={"/groups/" + group.id}
          state={{ groupsSearch: search || "?view=mine" }}
          aria-label={"Open " + group.name}
          className="absolute inset-0 z-0 rounded-2xl focus-visible:outline-2 focus-visible:outline-highlight"
        />
      )}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <GroupTypeBadge type={group.type} />
          {group.campus && <GroupCampusBadge campus={group.campus} />}
        </div>
        {isMember && <MyGroupRole groupId={group.id} />}
        {scope === "pending" && (
          <span className="badge badge-team">
            Awaiting approval
          </span>
        )}
      </div>
      <h3 dir="auto" className="truncate text-lg font-bold leading-7 sm:text-xl" title={group.name}>{group.name}</h3>
      <CardDescription className="mb-4 mt-1">{group.description}</CardDescription>
      <footer className="mt-auto flex min-h-10 flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          <span className="inline-flex items-center gap-1.5">
            <Users size={15} aria-hidden="true" />
            {memberCount} {memberLabel}
          </span>
        </div>
        {isMember && (
          <span aria-hidden="true" className="inline-flex items-center gap-1.5 text-sm font-semibold text-highlight">
            Open <ArrowUpRight size={15} />
          </span>
        )}
        {scope === "discover" && (group.type === "team" || group.type === "general") && (
          <GroupActions group={group} onChanged={onChanged} />
        )}
      </footer>
    </article>
  );
}
