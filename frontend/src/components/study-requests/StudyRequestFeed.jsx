import { useCallback, useState } from "react";
import SuccessNotice from "../ui/SuccessNotice";
import RequestDetailsModal from "./RequestDetailsModal";
import StudyRequestFilters from "./StudyRequestFilters";
import StudyRequestList from "./StudyRequestList";
import RequestStatusFilters from "./RequestStatusFilters";
import Pagination from "../ui/Pagination";
import useStudyRequestFilters from "../../hooks/useStudyRequestFilters";
import useStudyRequestPagination from "../../hooks/useStudyRequestPagination";

const modeLabels = { all: "All", online: "Online", insite: "On site" };
const modes = Object.keys(modeLabels);

export default function StudyRequestFeed({
  requests,
  loading,
  error,
  onRetry,
  onClaimed,
}) {
  const [selected, setSelected] = useState(null);
  const [claimed, setClaimed] = useState(false);
  const dismissClaimed = useCallback(() => setClaimed(false), []);
  const { params, search, sort, campus, campuses, matchingRequests, changeFilter, clearFilters } = useStudyRequestFilters(requests);
  const selectedMode = params.get("mode");
  const mode = modes.includes(selectedMode) ? selectedMode : "all";
  const visibleRequests = mode === "all" ? matchingRequests : matchingRequests.filter(request => request.mode === mode);
  const { page, totalPages, setPage, pageRequests } = useStudyRequestPagination(visibleRequests, sort);

  function changeFeedFilter(name, value) {
    changeFilter(name, value);
    setPage(1);
  }

  function clearFeedFilters() {
    clearFilters(["mode"]);
    setPage(1);
  }

  return (
    <section aria-labelledby="feed-title" className="space-y-4">
      <h3 id="feed-title" className="sr-only">Live Feed</h3>
      <RequestStatusFilters
        statuses={modes} status={mode} label="Study mode" labels={modeLabels}
        onChange={value => changeFeedFilter("mode", value === "all" ? "" : value)}
      />
      <StudyRequestFilters
        search={search}
        campus={campus}
        campuses={campuses}
        sort={sort}
        onSearchChange={value => changeFeedFilter("search", value)}
        onCampusChange={value => changeFeedFilter("campus", value)}
        onSortChange={value => changeFeedFilter("sort", value)}
      />
      {claimed && (
        <SuccessNotice
          message="Request submitted. Check My Claims for your session."
          onDismiss={dismissClaimed}
        />
      )}
      <StudyRequestList
        loading={loading}
        error={error}
        totalCount={requests.length}
        requests={pageRequests}
        onRetry={onRetry}
        onClearFilters={clearFeedFilters}
        onDetails={setSelected}
        onClaimed={(id) => {
          setClaimed(true);
          onClaimed(id);
        }}
      />
      {!loading && !error && (
        <Pagination label="Study request pages" page={page} totalPages={totalPages} onChange={setPage} />
      )}
      {selected && (
        <RequestDetailsModal
          request={selected}
          onClose={() => setSelected(null)}
        />
      )}
    </section>
  );
}
