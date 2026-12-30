import { Eye, EyeOff } from "lucide-react";
import { useId, useState } from "react";

export default function Input({ label, id, error, className = "", type, passwordToggle = false, ...props }) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const [visible, setVisible] = useState(false);
  const isPassword = type === "password" && passwordToggle;
  const describedBy = [props["aria-describedby"], error && inputId + "-error"].filter(Boolean).join(" ");
  const input = (
    <input
      {...props}
      id={inputId}
      type={isPassword && visible ? "text" : type}
      aria-invalid={Boolean(error)}
      aria-describedby={describedBy || undefined}
      className={`input ${isPassword ? "pe-12" : ""} ${className}`}
    />
  );
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={inputId} className="block text-sm font-medium text-fg">
          {label}
        </label>
      )}
      {isPassword ? (
        <div className="relative">
          {input}
          <button
            type="button"
            tabIndex={-1}
            disabled={props.disabled}
            aria-label={`${visible ? "Hide" : "Show"} ${label?.toLowerCase() || "password"}`}
            aria-controls={inputId}
            aria-pressed={visible}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => setVisible(value => !value)}
            className="absolute end-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-muted hover:bg-soft disabled:opacity-50"
          >
            {visible ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}
          </button>
        </div>
      ) : input}
      {error && (
        <p
          id={inputId + "-error"}
          role="alert"
          className="text-sm text-danger"
        >
          {error}
        </p>
      )}
    </div>
  );
}
