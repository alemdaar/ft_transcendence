import { useCallback } from "react";
import SuccessNotice from "../ui/SuccessNotice";
import RequestDetailsModal from "./RequestDetailsModal";
import { useState } from "react";
import { RefreshCw } from "lucide-react";
import Button from "../ui/Button";
import StudyRequestFilters from "./StudyRequestFilters";
import StudyRequestList from "./StudyRequestList";
import StudyRequestPagination from "./StudyRequestPagination";

const pageSize = 4;

export default function StudyRequestFeed({
  requests,
  loading,
  error,
  onRefresh,
  onClaimed,
}) {
  const [selected, setSelected] = useState(null);
  const [claimed, setClaimed] = useState(false);
  const dismissClaimed = useCallback(() => setClaimed(false), []);
  const [search, setSearch] = useState("");
  const [campus, setCampus] = useState("");
  const [page, setPage] = useState(1);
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
  const totalPages = Math.ceil(visibleRequests.length / pageSize);
  const currentPage = Math.min(page, Math.max(1, totalPages));
  const start = (currentPage - 1) * pageSize;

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
      >
        <Button
          variant="secondary"
          disabled={loading}
          onClick={onRefresh}
          aria-label="Refresh requests"
          title="Refresh requests"
        >
          <RefreshCw size={17} aria-hidden="true" />
        </Button>
      </StudyRequestFilters>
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
        requests={visibleRequests.slice(start, start + pageSize)}
        onRetry={onRefresh}
        onClearFilters={() => { changeSearch(""); changeCampus(""); }}
        onDetails={setSelected}
        onClaimed={(id) => {
          setClaimed(true);
          onClaimed(id);
        }}
      />
      {!loading && !error && (
        <StudyRequestPagination page={currentPage} totalPages={totalPages} onChange={setPage} />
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
