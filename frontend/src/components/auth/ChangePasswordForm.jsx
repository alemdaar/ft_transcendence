import { useState } from "react";
import { useNavigate } from "react-router-dom";
import useAuth from "../../hooks/useAuth";
import Button from "../ui/Button";
import Input from "../ui/Input";

export default function ChangePasswordForm() {
  const { changePassword } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    if (fields.password.length < 8 || fields.password.length > 128) {
      setError("Enter a new password with 8–128 characters.");
      return;
    }
    if (fields.password !== fields.confirmpassword) {
      setError("Passwords do not match.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      await changePassword(fields);
      navigate("/login", { replace: true, state: { passwordChanged: true } });
    } catch (error) {
      setError(error.retryAfter
        ? `${error.message} Try again in ${Math.ceil(error.retryAfter)} seconds.`
        : error.message);
      setBusy(false);
    }
  }

  return (
    <form className="card space-y-4 p-4 shadow-none lg:p-6" onSubmit={submit} aria-labelledby="change-password-title">
      <h2 id="change-password-title" className="text-xl font-bold tracking-tight sm:text-2xl">Change password</h2>
      <p className="text-sm text-muted">You’ll need to sign in again after changing your password.</p>
      <fieldset disabled={busy} className="space-y-4">
        <Input label="Current password" name="currentPassword" type="password" passwordToggle autoComplete="current-password" maxLength={128} required />
        <Input label="New password" name="password" type="password" passwordToggle autoComplete="new-password" minLength={8} maxLength={128} required />
        <Input label="Confirm new password" name="confirmpassword" type="password" passwordToggle autoComplete="new-password" maxLength={128} required />
      </fieldset>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <Button type="submit" disabled={busy}>{busy ? "Changing password…" : "Change password"}</Button>
    </form>
  );
}
