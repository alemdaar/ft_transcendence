import LiveRequestActions from './LiveRequestActions';
import StudyRequestCard from "./StudyRequestCard";
import StudyRequestResults from "./StudyRequestResults";

export default function StudyRequestList({
  loading,
  error,
  totalCount,
  requests,
  onRetry,
  onClearFilters,
  onDetails,
  onClaimed,
}) {
  const empty = totalCount === 0
    ? { title: "No posts created yet.", description: "Open requests from other students will appear here." }
    : { title: "No matching requests.", description: "Try a different search, campus or study mode.", onClear: onClearFilters };

  return (
    <StudyRequestResults loading={loading} error={error} onRetry={onRetry} empty={requests.length ? null : empty}>
      {requests.map((request) => (
        <StudyRequestCard key={request.id} request={request} expandDescription={false}>
          <LiveRequestActions request={request} onDetails={onDetails} onClaimed={onClaimed} />
        </StudyRequestCard>
      ))}
    </StudyRequestResults>
  );
}
