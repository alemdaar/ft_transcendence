import { SlidersHorizontal } from "lucide-react";
import SearchField from "../ui/SearchField";
import { maxGroupSearchLength } from "../../utils/search";
import { useId, useState } from "react";
import Button from "../ui/Button";
import SortOrderButton from "../ui/SortOrderButton";

export default function GroupFilters({ filters, onChange, scope }) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersId = useId();
  const hasOptions = Boolean(filters.type || filters.sort);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(8rem,auto)_minmax(9rem,auto)]">
      <SearchField
        key={scope}
        id="group-search"
        label="Search by group name"
        maxLength={maxGroupSearchLength}
        delay={400}
        placeholder={scope === "mine" ? "Search my groups…" : scope === "pending" ? "Search sent requests…" : "Search groups…"}
        value={filters.search}
        onChange={value => onChange("search", value)}
      />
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
      <div id={filtersId} className={`col-span-2 grid-cols-[minmax(0,1fr)_auto] gap-3 sm:contents ${filtersOpen ? "grid" : "hidden"}`}>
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
        <SortOrderButton sort={filters.sort} subject="groups" onChange={value => onChange("sort", value)} className="sm:w-full" compactOnMobile />
      </div>
    </div>
  );
}
