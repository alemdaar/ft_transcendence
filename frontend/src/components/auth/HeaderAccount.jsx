import { Link } from "react-router-dom";
import useAuth from "../../hooks/useAuth";
import UserIdentity from "./UserIdentity";

export default function HeaderAccount() {
  const { user, loading } = useAuth();
  if (loading)
    return (
      <span role="status" className="text-xs text-muted">
        Loading…
      </span>
    );
  if (user)
    return (
      <Link to="/profile" aria-label="Edit profile" className="rounded-full">
        <UserIdentity user={user} compact />
      </Link>
    );
  return (
    <Link to="/login" className="btn-secondary">
      Sign in
    </Link>
  );
}
