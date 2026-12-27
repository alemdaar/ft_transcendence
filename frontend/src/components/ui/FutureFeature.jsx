import { Clock3 } from "lucide-react";
import Button from "./Button";

export default function FutureFeature({
  icon: Icon = Clock3,
  title,
  description,
  actionLabel,
}) {
  return (
    <section className="flex min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-surface px-6 py-10 text-center">
      <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-soft text-muted">
        <Icon size={24} aria-hidden="true" />
      </span>
      <span className="badge mb-3 bg-soft text-muted">Coming soon</span>
      <h3 className="text-lg font-semibold text-fg">{title}</h3>
      <p className="mt-2 max-w-sm text-sm leading-6 text-muted">
        {description}
      </p>
      {actionLabel && (
        <Button variant="secondary" disabled className="mt-5">
          {actionLabel}
        </Button>
      )}
    </section>
  );
}
