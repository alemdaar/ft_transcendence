import UserIdentity from "./UserIdentity";
import SignOutButton from "./SignOutButton";
import useAuth from "../../hooks/useAuth";

export default function AccountMenu({ compact = false, onSignedOut, totalXp }) {
  const { user } = useAuth();
  if (!user) return null;

  return (
    <div className={compact ? "flex items-center gap-2" : "space-y-3"}>
      <UserIdentity user={user} compact={compact} totalXp={totalXp} />
      <SignOutButton compact={compact} onSignedOut={onSignedOut} />
    </div>
  );
}
