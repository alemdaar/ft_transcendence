import { useEffect, useEffectEvent } from "react";

export default function SuccessNotice({ message, onDismiss, variant = "success" }) {
  const dismissAutomatically = useEffectEvent(() => onDismiss());
  const colors = variant === "warning"
    ? "border-[color:var(--warning)]/25 bg-[var(--warning-soft)] text-[color:var(--warning)]"
    : "border-success-line bg-selected text-success";

  useEffect(() => {
    const timer = setTimeout(() => dismissAutomatically(), 5000);
    return () => clearTimeout(timer);
  }, [message]);

  return (
    <div
      role="status"
      className={`rounded-xl border p-3 text-sm ${colors}`}
    >
      {message}
    </div>
  );
}
