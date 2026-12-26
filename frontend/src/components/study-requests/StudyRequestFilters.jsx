import { Search } from "lucide-react";
import SortOrderButton from "../ui/SortOrderButton";

export default function StudyRequestFilters({
  search,
  campus,
  sort,
  onSearchChange,
  onCampusChange,
  onSortChange,
  campuses,
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2.5 sm:grid-cols-[minmax(0,1fr)_minmax(8rem,12rem)_auto]">
      <div className="relative col-span-2 min-w-0 sm:col-span-1">
        <label className="sr-only" htmlFor="request-search">
          Search by topic or description
        </label>
        <Search
          size={18}
          className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted"
          aria-hidden="true"
        />
        <input
          id="request-search"
          type="search"
          className="input filter-input min-h-11 py-2 ps-10"
          placeholder="Search by topic or description…"
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
        />
      </div>
      <div className="min-w-0">
        <label className="sr-only" htmlFor="request-campus">
          Filter by campus
        </label>
        <select
          id="request-campus"
          className="input filter-input h-full min-h-11 py-2"
          value={campus}
          onChange={(event) => onCampusChange(event.target.value)}
        >
          <option value="">All campuses</option>
          {campuses.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      </div>
      <SortOrderButton sort={sort} subject="study requests" onChange={onSortChange} compactOnMobile />
    </div>
  );
}
