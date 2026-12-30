import { useLocation } from "react-router-dom";
import VerifyEmailForm from "../components/auth/VerifyEmailForm";
import { emailError } from "../utils/accountInput";

export default function VerifyEmail() {
  const { state } = useLocation();
  const email = typeof state?.email === "string" && !emailError(state.email) ? state.email : "";
  const maskedEmail = email.replace(/^(.).*(@.*)$/, "$1•••$2");
  const cooldown = Number.isFinite(state?.retryAfter)
    ? Math.max(0, state.retryAfter)
    : 0;
  return (
    <main className="verification-page flex min-h-screen items-center justify-center bg-bg px-4 py-16">
      <section className="verification-card w-full max-w-sm rounded-2xl border border-line bg-surface p-6 shadow-sm">
        <div className="mb-6">
          <h1 className="text-lg font-bold tracking-tight text-fg">
            Enter the 6-digit code
          </h1>
          <p className="mt-1.5 break-words text-sm text-muted">
            {email ? (
              <>
                We sent it to <span className="font-medium">{maskedEmail}</span>
              </>
            ) : (
              "Use the email address you registered with."
            )}
          </p>
          <p className="mt-2 text-sm text-muted">
            After verification, sign in with 42 to finish registration.
          </p>
        </div>
        <VerifyEmailForm
          key={email}
          initialEmail={email}
          initialCooldown={cooldown}
        />
      </section>
    </main>
  );
}
