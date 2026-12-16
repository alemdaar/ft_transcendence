import { useEffect, useState } from "react";
import Button from "../ui/Button";
import Input from "../ui/Input";
import VerificationCodeInput from "./VerificationCodeInput";
import { verifyEmail, resendCode } from "../../services/auth";

export default function VerifyEmailForm({
  initialEmail = "",
  initialCooldown = 0,
}) {
  const [email, setEmail] = useState(initialEmail);
  const [code, setcode] = useState("");

  const [error, seterror] = useState("");
  const [redirecting, setRedirecting] = useState(false);
  const [success, setsuccess] = useState("");
  const [loading, setloading] = useState(false);
  const [coolDown, setCoolDown] = useState(initialCooldown);

  useEffect(() => {
    if (coolDown <= 0) return;
    const timer = setTimeout(() => setCoolDown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [coolDown]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (loading || redirecting) return;
    seterror("");
    setsuccess("");
    if (!email || !/^\d{6}$/.test(code)) {
      seterror("Email and a six-digit verification code are required.");
      return;
    }
    setloading(true);
    try {
      const data = await verifyEmail(email.trim().toLowerCase(), code);
      const url = URL.parse(data.authorizationUrl);
      const intraUrl =
        url?.origin === "https://api.intra.42.fr" &&
        url.pathname === "/oauth/authorize" &&
        !url.username &&
        !url.password;
      const previewUrl =
        import.meta.env.DEV &&
        import.meta.env.VITE_AUTH_MOCK === "true" &&
        data.authorizationUrl === "/auth/42";
      if (!intraUrl && !previewUrl) {
        throw new Error(
          "The server did not return a valid 42 authorization link.",
        );
      }
      window.location.href = data.authorizationUrl;
      setRedirecting(true);
    } catch (error) {
      seterror(error.message);
    } finally {
      setloading(false);
    }
  }

  async function handleResend() {
    if (loading || redirecting || coolDown > 0) return;
    seterror("");
    setsuccess("");
    if (!email) {
      seterror("Please enter your email address.");
      return;
    }
    setloading(true);
    try {
      await resendCode(email.trim().toLowerCase());
      setsuccess("A new code has been sent. Check your email.");
      setCoolDown(60);
    } catch (error) {
      seterror(error.message);
      if (error.retryAfter) setCoolDown(error.retryAfter);
    } finally {
      setloading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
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
          type="email"
          autoComplete="email"
          required
          value={email}
          disabled={loading || redirecting}
          onChange={(event) => setEmail(event.target.value)}
        />
      )}

      {success && (
        <p
          role="status"
          className="rounded-xl border border-success-line bg-selected p-3 text-sm text-success   "
        >
          {success}
        </p>
      )}

      <VerificationCodeInput
        value={code}
        onChange={(value) => {
          setcode(value);
          seterror("");
        }}
        disabled={loading || redirecting}
        invalid={Boolean(error)}
      />

      <Button
        type="submit"
        disabled={loading || code.length !== 6 || redirecting}
        className="w-full disabled:bg-soft disabled:text-muted disabled:opacity-100"
      >
        {redirecting ? "Opening 42…" : loading ? "Verifying..." : "Verify"}
      </Button>

      <p className="text-xs text-muted ">
        Didn't receive it?{" "}
        <button
          type="button"
          disabled={loading || redirecting || coolDown > 0}
          onClick={handleResend}
          className="cursor-pointer font-semibold text-highlight transition hover:text-highlight-hover hover:underline disabled:cursor-not-allowed disabled:opacity-50 disabled:no-underline  "
        >
          {coolDown > 0 ? `Resend in ${coolDown}s` : "Resend"}
        </button>
      </p>
    </form>
  );
}
