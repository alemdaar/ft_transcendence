import SearchField from "../ui/SearchField";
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
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2.5 sm:grid-cols-[minmax(0,1fr)_minmax(8rem,12rem)_auto]">
      <div className="col-span-2 min-w-0 sm:col-span-1">
        <SearchField
          id="request-search"
          label="Search by topic or description"
          placeholder="Search by topic or description…"
          value={search}
          onChange={onSearchChange}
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
