import { Inbox } from "lucide-react";
import Button from "../ui/Button";

const grid = "grid items-start gap-4 @min-[38rem]:grid-cols-2 @min-[38rem]:gap-5";

export default function StudyRequestResults({ loading, error, onRetry, empty, children }) {
  if (loading) {
    return (
      <div role="status" className="@container">
        <span className="sr-only">Loading study requests…</span>
        <div className={grid} aria-hidden="true">
          {[1, 2].map(number => (
            <div key={number} className="space-y-3 rounded-2xl border border-line bg-surface p-4 motion-safe:animate-pulse sm:p-5">
              <div className="h-5 w-16 rounded-full bg-soft" />
              <div className="h-5 w-3/5 rounded bg-soft" />
              <div className="h-4 w-full rounded bg-soft" />
              <div className="h-4 w-1/2 rounded bg-soft" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div role="alert" className="space-y-3 rounded-xl border border-danger-line bg-danger-soft p-4 text-danger">
        <p className="text-sm">{error}</p>
        <Button variant="secondary" onClick={onRetry}>Try again</Button>
      </div>
    );
  }

  if (empty) {
    return (
      <div className="grid justify-items-center gap-2 rounded-2xl border border-line bg-surface px-4 py-8 text-center sm:py-10" role="status">
        <span className="mb-1 grid size-10 place-items-center rounded-xl bg-selected text-highlight">
          <Inbox size={21} aria-hidden="true" />
        </span>
        <h3 className="text-base font-semibold">{empty.title}</h3>
        <p className="text-sm text-muted">{empty.description}</p>
        {empty.onClear && <Button variant="secondary" className="mt-1" onClick={empty.onClear}>Clear filters</Button>}
      </div>
    );
  }

  return <div className="@container"><div className={grid}>{children}</div></div>;
}
