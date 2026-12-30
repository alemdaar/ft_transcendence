import { Link } from "react-router-dom";

export default function PasswordRecoveryLayout({ title, children }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-bg px-4 py-16">
      <section className="card w-full max-w-md space-y-5" aria-labelledby="recovery-title">
        <h1 id="recovery-title" className="text-2xl font-bold tracking-tight">{title}</h1>
        {children}
        <Link to="/login" className="inline-block text-sm font-semibold text-highlight hover:underline">
          Back to sign in
        </Link>
      </section>
    </main>
  );
}
