import { useRef, useState } from "react";
import { Users } from "lucide-react";
import Button from "../ui/Button";
import SuccessNotice from "../ui/SuccessNotice";
import GroupPerson from "./GroupPerson";
import { changeGroupMemberRole } from "../../services/groupPeople";

export default function GroupMembersSection({
  groupId,
  members,
  profilesLoaded,
  loading,
  error,
  isOwner,
  onReload,
  onRoleChanged,
}) {
  const [busy, setBusy] = useState(null);
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const locked = useRef(false);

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

  return (
    <section
      aria-labelledby="group-members-title"
      className="space-y-4 border-t border-line pt-6"
    >
      <div className="flex items-center justify-between gap-3">
        <h3
          id="group-members-title"
          className="flex items-center gap-2 text-lg font-semibold"
        >
          <Users size={20} />
          Members ({members.length})
        </h3>
        <Button
          variant="ghost"
          disabled={loading || busy !== null}
          onClick={onReload}
        >
          Refresh members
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
          Loading members…
        </p>
      )}
      {!loading && !error && !profilesLoaded && (
        <p className="text-sm text-muted">
          Some profile information is unavailable. Memberships and roles are
          still shown.
        </p>
      )}
      {!loading && !error && !members.length && (
        <p className="text-sm text-muted">No members to show.</p>
      )}
      <ul className="divide-y divide-line">
        {members.map((member) => (
          <li
            key={member.id}
            className="flex flex-wrap items-center justify-between gap-4 py-4"
          >
            <GroupPerson
              profile={member.profile}
              userId={member.userID}
              date={member.joinedAt}
              dateLabel="Joined"
            />
            <div className="flex items-center gap-3">
              <span
                className={`badge ${member.role === "OWNER" ? "bg-selected text-highlight" : "bg-soft text-fg"}`}
              >
                {member.role}
              </span>
              {isOwner && member.role !== "OWNER" && (
                <Button
                  variant="secondary"
                  disabled={loading || busy !== null}
                  onClick={() => changeRole(member)}
                  aria-label={
                    (member.role === "ADMIN" ? "Demote" : "Promote") +
                    " member " +
                    member.id
                  }
                >
                  {busy === member.id
                    ? "Saving…"
                    : member.role === "ADMIN"
                      ? "Make member"
                      : "Make admin"}
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
