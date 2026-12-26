import { ChevronDown, ListFilter } from "lucide-react";

export default function RequestStatusFilters({ statuses, status, onChange, labels, label = "Request status" }) {
  const useCompactSelect = statuses.length > 3;
  const getLabel = value => labels?.[value] || value.charAt(0).toUpperCase() + value.slice(1);

  return (
    <div className="@container">
      <div role="group" aria-label={label} className={`flex flex-wrap gap-1.5 ${useCompactSelect ? "@max-[19rem]:hidden" : ""}`}>
        {statuses.map(value => (
          <button
            key={value}
            type="button"
            aria-pressed={status === value}
            onClick={() => onChange(value)}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-[13px] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-highlight motion-safe:transition-colors ${status === value
              ? "border-success-line bg-selected font-semibold text-highlight"
              : "border-transparent text-muted hover:bg-soft hover:text-fg"}`}
          >
            {getLabel(value)}
          </button>
        ))}
      </div>
      {useCompactSelect && (
        <div className="relative w-fit max-w-full @min-[19rem]:hidden">
          <select
            aria-label={label}
            value={status}
            onChange={event => onChange(event.target.value)}
            className="min-h-10 max-w-full appearance-none rounded-xl border border-success-line bg-selected py-1.5 ps-9 pe-8 text-sm font-medium text-highlight focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-highlight"
          >
            {statuses.map(value => <option key={value} value={value}>Status: {getLabel(value)}</option>)}
          </select>
          <ListFilter size={15} aria-hidden="true" className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-highlight" />
          <ChevronDown size={15} aria-hidden="true" className="pointer-events-none absolute end-2.5 top-1/2 -translate-y-1/2 text-highlight" />
        </div>
      )}
    </div>
  );
}
