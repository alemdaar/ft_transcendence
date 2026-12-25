import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { UserRoundPen } from "lucide-react";
import useAuth from "../../hooks/useAuth";
import SignOutButton from "./SignOutButton";
import UserIdentity from "./UserIdentity";

export default function HeaderAccount() {
  const { user, loading } = useAuth();
  const menu = useRef(null);

  useEffect(() => {
    if (!user || loading) return;

    function closeOnOutsideClick(event) {
      const details = menu.current;
      if (details?.open && !details.contains(event.target)) details.open = false;
    }

    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => document.removeEventListener("pointerdown", closeOnOutsideClick);
  }, [user, loading]);

  if (loading)
    return (
      <span role="status" className="text-xs text-muted">
        Loading…
      </span>
    );
  if (user)
    return (
      <details
        ref={menu}
        className="relative"
        onKeyDown={(event) => {
          if (event.key !== "Escape" || !event.currentTarget.open) return;
          event.currentTarget.open = false;
          event.currentTarget.querySelector("summary").focus();
        }}
      >
        <summary
          aria-label="Account options"
          className="cursor-pointer list-none rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-500 [&::-webkit-details-marker]:hidden"
        >
          <UserIdentity user={user} compact />
        </summary>
        <div className="absolute right-0 top-full mt-2 w-44 rounded-xl border border-line bg-surface p-1 shadow-lg">
          <Link
            to="/profile"
            className="btn-ghost w-full justify-start"
            onClick={() => { menu.current.open = false; }}
          >
            <UserRoundPen size={17} aria-hidden="true" />
            Edit profile
          </Link>
          <SignOutButton className="w-full justify-start" />
        </div>
      </details>
    );
  return (
    <Link to="/login" className="btn-secondary">
      Sign in
    </Link>
  );
}
