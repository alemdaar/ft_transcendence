import Button from "../ui/Button";
import GroupCard from "./GroupCard";
import GroupEmptyState from "./GroupEmptyState";

const gridClass = "grid items-start gap-4 @min-[36rem]:grid-cols-2 @min-[56rem]:grid-cols-3 sm:gap-5";

export default function GroupList({
  groups,
  loading,
  error,
  scope,
  filtered = false,
  search,
  onClearFilters,
  onDiscover,
  onRetry,
  onCreate,
  onChanged,
}) {
  if (loading)
    return (
      <div role="status" className="@container">
        <span className="sr-only">Loading groups…</span>
        <div className={gridClass} aria-hidden="true">
          {[1, 2, 3].map(index => (
            <div key={index} className="space-y-4 rounded-2xl border border-line bg-surface p-5 motion-safe:animate-pulse">
              <div className="h-8 w-12 rounded-lg bg-soft" />
              <div className="h-5 w-3/4 rounded bg-soft" />
              <div className="h-4 w-full rounded bg-soft" />
              <div className="h-4 w-2/3 rounded bg-soft" />
            </div>
          ))}
        </div>
      </div>
    );
  if (error)
    return (
      <div
        role="alert"
        className="rounded-xl border border-danger-line bg-danger-soft p-5 text-danger"
      >
        <p className="mb-4 text-sm">{error}</p>
        <Button variant="secondary" onClick={onRetry}>
          Try again
        </Button>
      </div>
    );
  if (groups.length === 0)
    return <GroupEmptyState scope={scope} filtered={filtered} search={search} onClearFilters={onClearFilters} onDiscover={onDiscover} onCreate={onCreate} />;
  return (
    <div className="@container">
      <div className={gridClass}>
        {groups.map((group) => (
          <GroupCard
            key={group.id}
            group={group}
            scope={scope}
            onChanged={onChanged}
          />
        ))}
      </div>
    </div>
  );
}
