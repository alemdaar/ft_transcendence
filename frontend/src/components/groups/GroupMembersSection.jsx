import { useEffect, useId, useRef, useState } from "react";
import { Ellipsis, Search, TriangleAlert } from "lucide-react";
import Button from "../ui/Button";
import Modal from "../ui/Modal";
import SuccessNotice from "../ui/SuccessNotice";
import GroupPerson from "./GroupPerson";
import { GroupRoleBadge } from "./GroupBadges";
import { changeGroupMemberRole, removeGroupMember } from "../../services/groupPeople";
import { normalizeProfile } from "../../utils/sessionProfiles";

const memberColumns = "sm:grid-cols-[minmax(0,1.5fr)_minmax(0,0.85fr)_minmax(0,0.85fr)_4rem]";

function MemberJoinedDate({ date, className }) {
  const joined = new Date(date);
  return (
    <p className={className}>
      <span className="sm:sr-only">Joined </span>
      {date && !Number.isNaN(joined.getTime())
        ? <time dateTime={date}>{joined.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</time>
        : <span>—</span>}
    </p>
  );
}

function closeMemberActions(menu) {
  menu.open = false;
  menu.querySelector("summary").focus({ preventScroll: true });
}

function positionMemberActions(details) {
  const trigger = details.getBoundingClientRect();
  const menu = details.querySelector("[data-member-actions]");
  const quickNav = document.getElementById("quick-navigation");
  const bottom = quickNav?.getClientRects().length
    ? quickNav.getBoundingClientRect().top
    : document.documentElement.clientHeight;

  const below = bottom - trigger.bottom - 16;
  const above = trigger.top - 16;
  const openAbove = menu.scrollHeight + 2 > below && above > below;
  menu.dataset.placement = openAbove ? "above" : "below";
  menu.style.maxHeight = `${Math.max(0, openAbove ? above : below)}px`;
}

function MemberActions({ member, menuName, canChangeRole, canRemove, disabled, onChangeRole, onRemove }) {
  if (!canChangeRole && !canRemove) return null;

  const memberName = member.profile?.name || "Unknown user";
  const leaving = member.isCurrentUser;

  return (
    <details
      name={menuName}
      className="relative"
      onToggle={(event) => {
        if (event.currentTarget.open) positionMemberActions(event.currentTarget);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && event.currentTarget.open) closeMemberActions(event.currentTarget);
      }}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
          event.currentTarget.open = false;
        }
      }}
    >
      <summary
        aria-label={`Actions for ${memberName}`}
        className="btn-secondary size-9 cursor-pointer list-none p-0 [&::-webkit-details-marker]:hidden"
      >
        <Ellipsis size={18} aria-hidden="true" />
      </summary>
      <div data-member-actions className="absolute end-0 top-full z-40 mt-2 w-44 overflow-y-auto overscroll-contain rounded-xl border border-line bg-surface p-1 shadow-lg data-[placement=above]:top-auto data-[placement=above]:bottom-full data-[placement=above]:mt-0 data-[placement=above]:mb-2">
        {canChangeRole && (
          <Button
            variant="ghost"
            className="w-full justify-start"
            disabled={disabled}
            aria-label={`${member.role === "ADMIN" ? "Demote" : "Promote"} member ${member.id}`}
            onClick={(event) => {
              closeMemberActions(event.currentTarget.closest("details"));
              onChangeRole(member);
            }}
          >
            {member.role === "ADMIN" ? "Make member" : "Make admin"}
          </Button>
        )}
        {canRemove && (
          <Button
            variant="ghost"
            className="w-full justify-start text-danger"
            disabled={disabled}
            aria-label={leaving ? "Leave group" : `Remove ${memberName} from group`}
            onClick={(event) => {
              closeMemberActions(event.currentTarget.closest("details"));
              onRemove(member);
            }}
          >
            {leaving ? "Leave group" : "Remove member"}
          </Button>
        )}
      </div>
    </details>
  );
}

export default function GroupMembersSection({
  groupId,
  groupsSearch,
  members,
  profilesLoaded,
  loading,
  error,
  isOwner,
  currentUser,
  onReload,
  onRoleChanged,
  onMemberRemoved,
  onLeft,
}) {
  const [busy, setBusy] = useState(null);
  const [removingId, setRemovingId] = useState(null);
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const searchId = useId();
  const locked = useRef(false);
  const memberList = useRef(null);
  const ownProfile = normalizeProfile({
    name: currentUser?.displayname,
    username: currentUser?.username,
    avatarUrl: currentUser?.avatarUrl,
  });
  const rows = members.map(member => {
    if (currentUser?.id == null || String(member.userID) !== String(currentUser.id)) {
      return { ...member, isCurrentUser: false };
    }
    return {
      ...member,
      isCurrentUser: true,
      profile: {
        name: ownProfile.name === "Unknown user" ? member.profile?.name : ownProfile.name,
        avatar: ownProfile.avatar || member.profile?.avatar,
      },
    };
  });
  const matching = rows.filter(member =>
    (member.profile?.name || "Unknown user").toLowerCase().includes(search.trim().toLowerCase()),
  );
  const hasMissingProfiles = rows.some(member => !member.profile?.name || member.profile.name === "Unknown user");
  const currentMembership = rows.find(member => member.isCurrentUser);
  const removalTarget = rows.find(member => member.id === removingId);
  const leaving = removalTarget?.isCurrentUser;
  const removalName = removalTarget?.profile?.name || "Unknown user";

  useEffect(() => {
    function closeOutside(event) {
      const menu = memberList.current?.querySelector("details[open]");
      if (menu && !menu.contains(event.target)) menu.open = false;
    }
    function reposition() {
      const menu = memberList.current?.querySelector("details[open]");
      if (menu) positionMemberActions(menu);
    }
    document.addEventListener("pointerdown", closeOutside);
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, { passive: true });
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition);
    };
  }, []);

  function canRemove(member) {
    if (!currentMembership || member.role === "OWNER") return false;
    return member.isCurrentUser || currentMembership.role === "OWNER" ||
      (currentMembership.role === "ADMIN" && member.role === "MEMBER");
  }

  async function changeRole(member) {
    if (!isOwner || member.role === "OWNER" || locked.current) return;
    locked.current = true;
    setBusy(member.id);
    setActionError("");
    setNotice("");
    const role = member.role === "ADMIN" ? "MEMBER" : "ADMIN";
    try {
      const result = await changeGroupMemberRole(groupId, member.id, role);
      onRoleChanged(member.id, role);
      setNotice(result.message || `User is now ${role}`);
    } catch (error) {
      setActionError(error.message);
    } finally {
      locked.current = false;
      setBusy(null);
    }
  }

  function closeRemoval() {
    setRemovingId(null);
    setActionError("");
  }

  function openRemoval(member) {
    setActionError("");
    setRemovingId(member.id);
  }

  async function confirmRemoval() {
    if (locked.current || loading || error || !removalTarget || !canRemove(removalTarget)) return;
    locked.current = true;
    setBusy(removalTarget.id);
    setActionError("");
    setNotice("");
    try {
      const result = await removeGroupMember(groupId, removalTarget.id);
      if (leaving) {
        onLeft();
      } else {
        onMemberRemoved(removalTarget.id);
        setNotice(result.message || "Member removed successfully.");
      }
      setRemovingId(null);
    } catch (error) {
      setActionError(error.message);
    } finally {
      locked.current = false;
      setBusy(null);
    }
  }

  return (
    <section aria-labelledby="group-members-title" className="min-w-0 space-y-4 rounded-2xl border border-line bg-surface p-4 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h3
          id="group-members-title"
          className="flex flex-wrap items-center gap-2.5 text-xl font-bold tracking-tight sm:text-2xl"
        >
          Members
          {!loading && !error && <span className="badge bg-soft tabular-nums text-muted">{members.length}</span>}
        </h3>
        <div className="relative min-w-0 sm:w-full sm:max-w-md">
          <label htmlFor={searchId} className="sr-only">Search members</label>
          <Search size={18} aria-hidden="true" className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-muted" />
          <input id={searchId} type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search members…" className="input filter-input min-h-11 ps-10" />
        </div>
      </div>
      {notice && (
        <SuccessNotice message={notice} onDismiss={() => setNotice("")} />
      )}
      {(error || (!removalTarget && actionError)) && (
        <div
          role="alert"
          className="space-y-3 rounded-xl border border-danger-line bg-danger-soft p-3 text-sm text-danger"
        >
          <p>{error || actionError}</p>
          {error && <Button variant="secondary" onClick={onReload}>Try again</Button>}
        </div>
      )}
      {loading && (
        <p role="status" className="text-sm text-muted">
          Loading members…
        </p>
      )}
      {!loading && !error && !profilesLoaded && hasMissingProfiles && (
        <p role="status" className="flex w-fit items-start gap-2 rounded-lg bg-[var(--warning-soft)] px-2.5 py-1.5 text-xs text-[color:var(--warning)]">
          <TriangleAlert size={14} aria-hidden="true" className="shrink-0" />
          <span>Some profile information is unavailable. Memberships and roles are still shown.</span>
        </p>
      )}
      {!loading && !error && !matching.length && (
        <p role="status" className="text-sm text-muted">{members.length ? "No members match your search." : "No members to show."}</p>
      )}
      {!!matching.length && (
        <div aria-hidden="true" className={`hidden gap-4 border-b border-line px-2 pb-2 text-xs font-semibold text-muted sm:grid ${memberColumns}`}>
          <span>Member</span>
          <span>Joined</span>
          <span>Role</span>
          <span className="text-end">Actions</span>
        </div>
      )}
      <ul ref={memberList} className="divide-y divide-line">
        {matching.map((member) => (
          <li
            key={member.id}
            className={`grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 py-3.5 sm:gap-4 sm:px-2 ${memberColumns}`}
          >
            <GroupPerson
              profile={member.profile}
              profileLink={!member.isCurrentUser && typeof groupsSearch === "string"
                ? { to: `/profile/${member.userID}`, state: { groupId, groupsSearch } }
                : undefined}
              isCurrentUser={member.isCurrentUser}
              showAvatar
              wrapName
            >
              <MemberJoinedDate date={member.joinedAt} className="mt-1 text-xs text-muted sm:hidden" />
            </GroupPerson>
            <MemberJoinedDate date={member.joinedAt} className="hidden text-sm text-muted sm:block" />
            <div className="flex min-w-0 items-center justify-end sm:justify-start">
              <GroupRoleBadge role={member.role} />
            </div>
            <div className="flex justify-end">
              <MemberActions
                member={member}
                menuName={`${searchId}-member-actions`}
                canChangeRole={isOwner && member.role !== "OWNER"}
                canRemove={!error && canRemove(member)}
                disabled={loading || busy !== null}
                onChangeRole={changeRole}
                onRemove={openRemoval}
              />
            </div>
          </li>
        ))}
      </ul>
      {removalTarget && (
        <Modal
          open
          onClose={closeRemoval}
          busy={busy !== null}
          title={leaving ? "Leave group?" : "Remove member?"}
          description={leaving ? "You will lose access to this group." : `${removalName} will lose access to this group.`}
        >
          {actionError && (
            <p role="alert" className="mb-4 text-sm text-danger">{actionError}</p>
          )}
          <div className="flex flex-wrap justify-end gap-3">
            <Button variant="secondary" disabled={busy !== null} onClick={closeRemoval}>Cancel</Button>
            <Button
              variant="danger"
              disabled={loading || busy !== null || Boolean(error) || !canRemove(removalTarget)}
              aria-busy={busy !== null}
              onClick={confirmRemoval}
            >
              {busy !== null ? "Saving…" : leaving ? "Leave group" : "Remove member"}
            </Button>
          </div>
        </Modal>
      )}
    </section>
  );
}
