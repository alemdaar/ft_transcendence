import { useCallback, useState } from "react";
import SuccessNotice from "../ui/SuccessNotice";
import RequestDetailsModal from "./RequestDetailsModal";
import StudyRequestFilters from "./StudyRequestFilters";
import StudyRequestList from "./StudyRequestList";
import Pagination from "../ui/Pagination";
import useStudyRequestPagination from "../../hooks/useStudyRequestPagination";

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
  const [search, setSearch] = useState("");
  const [campus, setCampus] = useState("");
  const normalizedCampus = campus.trim().replace(/\s+/g, " ").toLowerCase();
  const query = search.trim().toLowerCase();
  const visibleRequests = requests.filter(
    (request) =>
      (!campus ||
        (request.campus || "").trim().replace(/\s+/g, " ").toLowerCase() ===
          normalizedCampus) &&
      `${request.topic || ""} ${request.description || ""}`
        .toLowerCase()
        .includes(query),
  );
  const { page, totalPages, setPage, pageRequests } = useStudyRequestPagination(visibleRequests);

  function changeSearch(value) {
    setSearch(value);
    setPage(1);
  }

  function changeCampus(value) {
    setCampus(value);
    setPage(1);
  }

  return (
    <section aria-labelledby="feed-title" className="space-y-5">
      <h3 id="feed-title" className="sr-only">
        Live Feed{!loading && !error ? " (" + requests.length + ")" : ""}
      </h3>
      <StudyRequestFilters
        search={search}
        campus={campus}
        onSearchChange={changeSearch}
        onCampusChange={changeCampus}
      />
      {claimed && (
        <SuccessNotice
          message="Request submitted. Check My Activity for your session."
          onDismiss={dismissClaimed}
        />
      )}
      <StudyRequestList
        loading={loading}
        error={error}
        totalCount={requests.length}
        requests={pageRequests}
        onRetry={onRetry}
        onClearFilters={() => { changeSearch(""); changeCampus(""); }}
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
