import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import PasswordRecoveryLayout from "../components/auth/PasswordRecoveryLayout";
import Button from "../components/ui/Button";
import Input from "../components/ui/Input";
import useAuth from "../hooks/useAuth";
import { newPasswordError } from "../utils/accountInput";

export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get("token");
  const validLink = /^[a-f0-9]{64}$/.test(token ?? "");
  const navigate = useNavigate();
  const { resetPassword } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [rejectedToken, setRejectedToken] = useState(null);

  async function submit(event) {
    event.preventDefault();
    if (busy || !validLink) return;
    const { password, confirmpassword } = Object.fromEntries(new FormData(event.currentTarget));
    const problem = newPasswordError(password, confirmpassword);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError("");
    try {
      await resetPassword({ token, password, confirmpassword });
      navigate("/login", { replace: true, state: { passwordReset: true } });
    } catch (error) {
      if (error.status === 400 && error.message === "Invalid or expired reset token") {
        setRejectedToken(token);
      }
      setError(error.retryAfter
        ? `Too many requests. Try again in ${Math.ceil(error.retryAfter)} seconds.`
        : error.message);
      setBusy(false);
    }
  }

  return (
    <PasswordRecoveryLayout title="Reset password">
      {validLink && rejectedToken !== token ? (
        <form onSubmit={submit} onInput={() => setError("")} className="space-y-4">
          <fieldset disabled={busy} className="space-y-4">
            <Input label="New password" name="password" type="password" passwordToggle autoComplete="new-password" minLength={8} maxLength={128} required />
            <Input label="Confirm new password" name="confirmpassword" type="password" passwordToggle autoComplete="new-password" maxLength={128} required />
          </fieldset>
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <div className="flex justify-end">
            <Button type="submit" disabled={busy}>{busy ? "Resetting…" : "Reset password"}</Button>
          </div>
        </form>
      ) : (
        <p role="alert" className="text-sm text-danger">This password reset link is invalid or has expired.</p>
      )}
      {(!validLink || rejectedToken === token) && (
        <Link to="/forgot-password" className="block text-sm font-semibold text-highlight hover:underline">
          Request a new reset link
        </Link>
      )}
    </PasswordRecoveryLayout>
  );
}
