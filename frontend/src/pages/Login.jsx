import Intra42Button from '../components/auth/Intra42Button';
import LoginForm from "../components/auth/LoginForm.jsx";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import hat from "../assets/hat.svg";

export default function Login() {
  const [params] = useSearchParams();
  const { state } = useLocation();
  const accountExists = params.get("authError") === "account-exists";

  return (
    <main className="flex min-h-screen items-center justify-center bg-bg px-4 py-16 transition-colors duration-300 ">
      <section className="w-full max-w-md rounded-2xl border border-line bg-surface p-8 shadow-lg shadow-zinc-900/5 transition-colors duration-300   ">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-soft text-3xl ">
            <img
              src={hat}
              alt=""
              className="h-8 w-8 object-contain dark:brightness-0 dark:invert"
            />
          </div>

          <h1 className="text-3xl font-bold tracking-tight text-fg ">
            Welcome Back
          </h1>

          <p className="mt-2 text-sm text-muted ">
            Sign in to continue your learning journey.
          </p>
        </div>

        {accountExists && (
          <p role="alert" className="mb-5 rounded-xl border border-danger-line bg-danger-soft p-3 text-sm text-danger">
            Account already exists. Sign in with your existing email and password or continue with 42.
          </p>
        )}

        {state?.passwordChanged === true && (
          <p role="status" className="mb-5 rounded-xl bg-selected p-3 text-sm text-highlight">
            Password changed. Please sign in again.
          </p>
        )}
        {state?.passwordReset === true && (
          <p role="status" className="mb-5 rounded-xl bg-selected p-3 text-sm text-highlight">
            Password reset. Please sign in again.
          </p>
        )}

        <div className="mb-5">
          <Intra42Button dividerPosition="after" />
        </div>
        <LoginForm />

        <div className="mt-4 text-end text-sm">
          <Link to="/forgot-password" className="font-semibold text-highlight hover:underline">
            Forgot password?
          </Link>
        </div>

        <p className="mt-6 text-center text-sm text-muted ">
          Don't have an account?{" "}
          <Link
            to="/register"
            className="font-semibold text-highlight hover:text-highlight-hover hover:underline  "
          >
            Sign up
          </Link>
        </p>
      </section>
    </main>
  );
}
