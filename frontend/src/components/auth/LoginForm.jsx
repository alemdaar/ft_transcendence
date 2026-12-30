import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import useAuth from "../../hooks/useAuth";
import useFieldErrors from "../../hooks/useFieldErrors";
import { currentPasswordError, emailError } from "../../utils/accountInput";
import Button from "../ui/Button";
import Input from "../ui/Input";
import PasswordToggle from "./PasswordToggle";

export default function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const { state } = useLocation();
  const [showPassword, setShowPassword] = useState(false);
  const fields = useFieldErrors({ email: emailError(email) });

  async function handleSubmit(event) {
    event.preventDefault();
    if (loading) return;
    setError("");
    if (!fields.validate(event.currentTarget)) return;
    const problem = currentPasswordError(password);
    if (problem || password.length < 8) {
      setError(problem || "Password should contain at least 8 characters.");
      event.currentTarget.elements.password.focus();
      return;
    }
    setLoading(true);
    try {
      await signIn(email, password);
      const from = state?.from;
      navigate(typeof from === "string" && /^\/(?![\\/])/.test(from) ? from : "/", { replace: true });
    } catch (error) {
      setError(error.message || "Unable to sign in.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} onBlur={fields.onBlur} onInput={() => setError("")} className="space-y-4" aria-describedby={error ? 'sign-in-error' : undefined}>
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
        maxLength={254}
        required
        placeholder="Enter your email"
        value={email}
        disabled={loading}
        error={fields.errorFor("email")}
        onChange={event => setEmail(event.target.value)}
        className="w-full"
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
            maxLength={128}
            placeholder="Password"
            value={password}
            disabled={loading}
            onChange={event => setPassword(event.target.value)}
            className="pe-12"
          />
        </div>
        <Button type="submit" disabled={loading} className="col-start-1 row-start-2 w-full">
          {loading ? "Signing in..." : "Sign in"}
        </Button>
        <PasswordToggle inputId="login-password" visible={showPassword} onChange={setShowPassword} disabled={loading} />
      </div>
    </form>
  );
}
