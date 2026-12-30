import { useState } from "react";
import { LogOut } from "lucide-react";
import { useNavigate } from "react-router-dom";
import useAuth from "../../hooks/useAuth";
import Button from "../ui/Button";

export default function SignOutButton({ compact = false, onSignedOut, className }) {
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogout() {
    setLoading(true);
    setError("");
    try {
      await signOut();
      onSignedOut?.();
      navigate("/login", { replace: true });
    } catch (error) {
      setError(error.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <Button
        variant="ghost"
        className={className}
        disabled={loading}
        onClick={handleLogout}
        aria-label="Sign out"
      >
        <LogOut size={17} aria-hidden="true" />
        {!compact && (loading ? "Signing out…" : "Sign out")}
      </Button>
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </>
  );
}
