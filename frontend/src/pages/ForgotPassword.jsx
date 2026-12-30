import { useState } from "react";
import PasswordRecoveryLayout from "../components/auth/PasswordRecoveryLayout";
import Button from "../components/ui/Button";
import Input from "../components/ui/Input";
import { forgotPassword } from "../services/auth";
import useFieldErrors from "../hooks/useFieldErrors";
import { emailError } from "../utils/accountInput";

export default function ForgotPassword() {
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const fields = useFieldErrors({ email: emailError(email) });

  async function submit(event) {
    event.preventDefault();
    if (busy || !fields.validate(event.currentTarget)) return;
    setBusy(true);
    setError("");
    try {
      await forgotPassword(email.trim().toLowerCase());
      setSent(true);
    } catch (error) {
      setError(error.retryAfter
        ? `Too many requests. Try again in ${Math.ceil(error.retryAfter)} seconds.`
        : error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <PasswordRecoveryLayout title="Forgot password">
      {sent ? (
        <p role="status" className="rounded-xl bg-selected p-3 text-sm text-highlight">
          If an account exists, password reset instructions will be sent.
        </p>
      ) : (
        <form onSubmit={submit} onBlur={fields.onBlur} className="space-y-4">
          <Input
            label="Email address"
            name="email"
            type="email"
            autoComplete="email"
            maxLength={254}
            required
            disabled={busy}
            value={email}
            error={fields.errorFor("email")}
            onChange={event => {
              setEmail(event.target.value);
              setError("");
            }}
          />
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <div className="flex justify-end">
            <Button type="submit" disabled={busy}>{busy ? "Sending…" : "Send reset link"}</Button>
          </div>
        </form>
      )}
    </PasswordRecoveryLayout>
  );
}
