import { useEffect, useState } from "react";
import Button from "../ui/Button";
import Input from "../ui/Input";
import SuccessNotice from "../ui/SuccessNotice";
import VerificationCodeInput from "./VerificationCodeInput";
import { verifyEmail, resendCode } from "../../services/auth";
import useFieldErrors from "../../hooks/useFieldErrors";
import { emailError } from "../../utils/accountInput";

export default function VerifyEmailForm({
  initialEmail = "",
  initialCooldown = 0,
}) {
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState("");

  const [error, setError] = useState("");
  const [redirecting, setRedirecting] = useState(false);
  const [success, setSuccess] = useState("");
  const [pending, setPending] = useState(null);
  const loading = pending !== null;
  const fields = useFieldErrors({ email: emailError(email) });
  const [coolDown, setCoolDown] = useState(initialCooldown);

  useEffect(() => {
    if (coolDown <= 0) return;
    const timer = setTimeout(() => setCoolDown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [coolDown]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (loading || redirecting) return;
    setError("");
    setSuccess("");
    if (!fields.validate(event.currentTarget)) return;
    if (!/^\d{6}$/.test(code)) {
      setError("Email and a six-digit verification code are required.");
      return;
    }
    setPending("verify");
    try {
      const data = await verifyEmail(email.trim().toLowerCase(), code);
      const url = URL.parse(data.authorizationUrl);
      const intraUrl =
        url?.origin === "https://api.intra.42.fr" &&
        url.pathname === "/oauth/authorize" &&
        !url.username &&
        !url.password;
      if (!intraUrl) {
        throw new Error(
          "The server did not return a valid 42 authorization link.",
        );
      }
      window.location.href = data.authorizationUrl;
      setRedirecting(true);
    } catch (error) {
      setError(error.message);
    } finally {
      setPending(null);
    }
  }

  async function handleResend(event) {
    if (loading || redirecting || coolDown > 0) return;
    if (!fields.validate(event.currentTarget.form)) return;
    setError("");
    setSuccess("");
    setPending("resend");
    try {
      const data = await resendCode(email.trim().toLowerCase());
      setCode("");
      setSuccess(data.message || "If a pending registration exists, a new code will be sent.");
      setCoolDown(60);
    } catch (error) {
      setError(error.message);
      if (error.retryAfter) setCoolDown(error.retryAfter);
    } finally {
      setPending(null);
    }
  }

  return (
    <form onSubmit={handleSubmit} onBlur={fields.onBlur} className="space-y-5">
      {error && (
        <p
          id="verification-error"
          role="alert"
          className="rounded-xl border border-danger-line bg-danger-soft p-3 text-sm text-danger"
        >
          {error}
        </p>
      )}
      {!initialEmail && (
        <Input
          label="Email address"
          id="verification-email"
          name="email"
          type="email"
          maxLength={254}
          autoComplete="email"
          required
          value={email}
          disabled={loading || redirecting}
          error={fields.errorFor("email")}
          onChange={(event) => {
            setEmail(event.target.value);
            setError("");
            setSuccess("");
          }}
        />
      )}

      {success && (
        <SuccessNotice message={success} onDismiss={() => setSuccess("")} />
      )}

      <VerificationCodeInput
        value={code}
        onChange={(value) => {
          setCode(value);
          setError("");
        }}
        disabled={loading || redirecting}
        invalid={Boolean(error)}
      />

      <Button
        type="submit"
        disabled={loading || code.length !== 6 || redirecting}
        className="w-full disabled:bg-soft disabled:text-muted disabled:opacity-100"
      >
        {redirecting ? "Opening 42…" : pending === "verify" ? "Verifying..." : "Verify"}
      </Button>

      <p className="text-xs text-muted ">
        Didn't receive it?{" "}
        <button
          type="button"
          disabled={loading || redirecting || coolDown > 0}
          onClick={handleResend}
          className="cursor-pointer font-semibold text-highlight transition hover:text-highlight-hover hover:underline disabled:cursor-not-allowed disabled:opacity-50 disabled:no-underline  "
        >
          {pending === "resend" ? "Sending…" : coolDown > 0 ? `Resend in ${coolDown}s` : "Resend"}
        </button>
      </p>
    </form>
  );
}
