import { useId } from 'react';
import StudyRequestCard from './StudyRequestCard';
import RequestActivityActions, { RequestManagementMenu } from './RequestActivityActions';
import StudyRequestResults from './StudyRequestResults';
import Pagination from '../ui/Pagination';
import useStudyRequestPagination from '../../hooks/useStudyRequestPagination';

export default function RequestActivityList({ requests, loading, error, scope, status, sort, onRetry, onClearFilters, onEdit, onDelete }) {
  const menuName = useId();
  const { page, totalPages, setPage, pageRequests } = useStudyRequestPagination(requests, sort);
  const isMine = scope === 'mine';
  const empty = onClearFilters ? {
    title: `No matching ${isMine ? 'requests' : 'claims'}.`,
    description: 'Try a different search or campus.',
    onClear: onClearFilters,
  } : {
    title: `No ${status} ${isMine ? 'requests' : 'claims'}.`,
    description: isMine
      ? 'Requests you post with this status will appear here.'
      : 'Requests you offer to help with will appear here as their status changes.',
  };

  return (
    <>
      <StudyRequestResults loading={loading} error={error} onRetry={onRetry} empty={requests.length ? null : empty}>
        {pageRequests.map(request => {
          const canManage = isMine && request.status === 'open';
          const hasSession = Boolean(request.session?.id) && ['pending', 'claimed'].includes(request.status);
          return (
            <StudyRequestCard
              key={request.id}
              request={request}
              management={canManage && <RequestManagementMenu request={request} name={menuName} onEdit={onEdit} onDelete={onDelete} />}
            >
              {hasSession && <RequestActivityActions request={request} scope={scope} />}
            </StudyRequestCard>
          );
        })}
      </StudyRequestResults>
      {!loading && !error && <Pagination label="Study request pages" page={page} totalPages={totalPages} onChange={setPage} />}
    </>
  );
}
