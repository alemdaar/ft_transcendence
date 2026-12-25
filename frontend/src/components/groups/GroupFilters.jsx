import { ArrowDownUp, Search, SlidersHorizontal, X } from "lucide-react";
import { useId, useState } from "react";
import Button from "../ui/Button";

export default function GroupFilters({ filters, onChange, scope }) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersId = useId();
  const hasOptions = Boolean(filters.type || filters.sort);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(8rem,auto)_minmax(9rem,auto)]">
      <div className="relative min-w-0">
        <label htmlFor="group-search" className="sr-only">Search by group name</label>
        <Search size={19} aria-hidden="true" className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-muted" />
        <input id="group-search" type="search" className={`input filter-input min-h-11 ps-10 [&::-webkit-search-cancel-button]:hidden ${filters.search ? "pe-11" : ""}`}
          placeholder={scope === "mine" ? "Search my groups…" : scope === "pending" ? "Search sent requests…" : "Search groups…"}
          value={filters.search} onChange={event => onChange('search', event.target.value)} />
        {filters.search && (
          <button type="button" aria-label="Clear group search" onClick={() => onChange("search", "")}
            className="absolute end-1 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-lg text-muted hover:bg-soft hover:text-fg">
            <X size={17} aria-hidden="true" />
          </button>
        )}
      </div>
      <Button
        variant="secondary"
        className={`size-11 p-0 sm:hidden ${filtersOpen || hasOptions ? "text-highlight ring-highlight" : ""}`}
        aria-label="Filter and sort groups"
        aria-expanded={filtersOpen}
        aria-controls={filtersId}
        onClick={() => setFiltersOpen(open => !open)}
      >
        <SlidersHorizontal size={18} aria-hidden="true" />
      </Button>
      <div id={filtersId} className={`col-span-2 grid-cols-2 gap-3 sm:contents ${filtersOpen ? "grid" : "hidden"}`}>
        <div className="relative min-w-0">
          <label htmlFor="group-type-filter" className="sr-only">Group type</label>
          <select
            id="group-type-filter"
            className="input filter-input min-h-11 ps-9"
            value={filters.type}
            onChange={(event) => onChange("type", event.target.value)}
          >
            <option value="">All types</option>
            <option value="team">Team</option>
            <option value="general">General</option>
          </select>
          <SlidersHorizontal size={16} aria-hidden="true" className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted" />
        </div>
        <div className="relative min-w-0">
          <label htmlFor="group-sort" className="sr-only">Sort by</label>
          <select
            id="group-sort"
            className="input filter-input min-h-11 ps-9"
            value={filters.sort}
            onChange={(event) => onChange("sort", event.target.value)}
          >
            <option value="">Newest first</option>
            <option value="oldest">Oldest first</option>
          </select>
          <ArrowDownUp size={16} aria-hidden="true" className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted" />
        </div>
      </div>
    </div>
  );
}
