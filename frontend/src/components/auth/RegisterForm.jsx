import { useState } from "react";
import { useNavigate } from "react-router-dom";
import useFieldErrors from "../../hooks/useFieldErrors";
import { submitRegistration } from "../../services/registration";
import { emailError, newPasswordError } from "../../utils/accountInput";
import Button from "../ui/Button";
import Input from "../ui/Input";
import PasswordToggle from "./PasswordToggle";

export default function RegisterForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const fields = useFieldErrors({ email: emailError(email) });

  async function handleSubmit(event) {
    event.preventDefault();
    if (loading) return;
    setError("");
    if (!fields.validate(event.currentTarget)) return;
    const problem = newPasswordError(password, confirmation);
    if (problem) {
      setError(problem);
      return;
    }
    const data = { email, password, confirmpassword: confirmation };
    setLoading(true);
    try {
      const verification = await submitRegistration(data);
      navigate("/verify-email", { state: verification });
    } catch (error) {
      setError(error.message || "Registration failed. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} onBlur={fields.onBlur} onInput={() => setError("")} className="space-y-4" aria-describedby={error ? 'register-error' : undefined}>
      {error && (
        <p
          id="register-error"
          role="alert"
          className="rounded-xl border border-danger-line bg-danger-soft p-3 text-sm text-danger"
        >
          {error}
        </p>
      )}

      <Input
        label="Email address"
        id="register-email"
        name="email"
        type="email"
        maxLength={254}
        placeholder="Enter your email address"
        value={email}
        disabled={loading}
        error={fields.errorFor("email")}
        onChange={event => setEmail(event.target.value)}
        autoComplete="username"
        required
        className="w-full"
      />

      <div className="grid gap-y-4">
        <div className="col-start-1 row-start-1">
          <Input
            label="Password"
            id="register-password"
            name="password"
            type={showPassword ? "text" : "password"}
            placeholder="At least 8 characters"
            value={password}
            disabled={loading}
            onChange={event => setPassword(event.target.value)}
            autoComplete="new-password"
            minLength={8}
            maxLength={128}
            required
            className="pe-12"
          />
        </div>
        <div className="col-start-1 row-start-2">
          <Input
            label="Confirm password"
            id="register-confirm-password"
            name="confirmpassword"
            type={showConfirmation ? "text" : "password"}
            placeholder="Re-enter your password"
            value={confirmation}
            disabled={loading}
            onChange={event => setConfirmation(event.target.value)}
            autoComplete="new-password"
            minLength={8}
            maxLength={128}
            required
            className="pe-12"
          />
        </div>

        <Button type="submit" disabled={loading} className="col-start-1 row-start-3 w-full">
          {loading ? "Creating account..." : "Create account"}
        </Button>
        <PasswordToggle inputId="register-password" visible={showPassword} onChange={setShowPassword} disabled={loading} />
        <PasswordToggle
          inputId="register-confirm-password"
          visible={showConfirmation}
          onChange={setShowConfirmation}
          disabled={loading}
          confirm
        />
      </div>
    </form>
  );
}
