import useAuth from "../../hooks/useAuth";
import { useNavigate } from "react-router-dom";
import { useState } from "react";
import hideIcon from "../../assets/hide.svg";
import showIcon from "../../assets/show.svg";
import Button from "../ui/Button";
import Input from "../ui/Input";

export default function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);

  const handleChange = (e) => setEmail(e.target.value);
  const handlePass = (e) => setPassword(e.target.value);
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setError("");
    if (!email && !password) {
      setError("Please enter email and password");
      return;
    }
    if (!email.includes("@")) {
      setError("Please include '@' in email Address");
      return;
    }
    if (password.length < 8) {
      setError("Password should contain at least 8 characters");
      return;
    }
    setLoading(true);
    try {
      await signIn(email.trim().toLowerCase(), password);
      navigate("/", { replace: true });
    } catch (error) {
      setError(error.message || "Unable to sign in.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4" aria-describedby={error ? 'sign-in-error' : undefined}>
      {error && (
        <p id="sign-in-error" role="alert" className="mb-4 rounded-xl border border-danger-line bg-danger-soft p-3 text-sm text-danger">
          {error}
        </p>
      )}

      <Input
        label="Email address"
        id="login-email"
        name="email"
        type="email"
        autoComplete="username"
        required
        placeholder="Enter your email"
        value={email}
        onChange={handleChange}
        className="w-full "
      />
      <div className="grid gap-y-4">
        <div className="col-start-1 row-start-1">
          <Input
            label="Password"
            id="login-password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            minLength={8}
            placeholder="Password"
            value={password}
            onChange={handlePass}
            className="pe-12"
          />
        </div>
        <Button type="submit" disabled={loading} className="col-start-1 row-start-2 w-full">
          {loading ? "Signing in..." : "Sign in"}
        </Button>
        <button
          type="button"
          aria-label={showPassword ? "Hide password" : "Show password"}
          aria-controls="login-password"
          aria-pressed={showPassword}
          onClick={() => setShowPassword(value => !value)}
          className="z-10 col-start-1 row-start-1 mb-2 me-3 self-end justify-self-end rounded-lg p-1 text-muted transition hover:bg-soft"
        >
          <img
            src={showPassword ? hideIcon : showIcon}
            alt=""
            className="h-5 w-5 opacity-70 hover:opacity-100 dark:brightness-0 dark:invert dark:opacity-90"
          />
        </button>
      </div>
    </form>
  );
}
