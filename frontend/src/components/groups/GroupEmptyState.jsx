import { Clock, RotateCcw, Search, Users } from "lucide-react";
import Button from "../ui/Button";

export default function GroupEmptyState({ scope, filtered, search, onClearFilters, onDiscover, onCreate }) {
  const pending = scope === "pending";
  const Icon = filtered ? Search : pending ? Clock : Users;
  const title = filtered ? "No groups found" : pending ? "No pending requests" : "No groups yet";

  return (
    <div className="flex min-h-64 flex-col items-center justify-center rounded-2xl border border-line bg-surface px-5 py-12 text-center sm:min-h-80">
      <span className="mb-4 grid size-14 place-items-center rounded-2xl bg-selected text-highlight">
        <Icon size={25} aria-hidden="true" />
      </span>
      <div role="status">
        <h2 className="text-xl font-bold tracking-tight sm:text-2xl">{title}</h2>
        {filtered && (
          <p className="mt-2 break-words text-sm text-muted" dir="auto">
            {search ? `No matches for “${search}”. Try another name or clear your filters.` : "Try another group type or clear your filters."}
          </p>
        )}
      </div>
      {filtered ? (
        <Button variant="secondary" onClick={onClearFilters} className="mt-5 min-h-11 text-highlight">
          <RotateCcw size={16} aria-hidden="true" /> Clear search &amp; filters
        </Button>
      ) : !pending && (
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          {scope === "mine" && <Button variant="secondary" onClick={onDiscover}>Discover groups</Button>}
          <Button onClick={onCreate}>Create Group</Button>
        </div>
      )}
    </div>
  );
}
