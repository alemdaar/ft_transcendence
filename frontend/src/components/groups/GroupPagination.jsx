import Pagination from "../ui/Pagination";

export default function GroupPagination({ pagination, loading, onChange }) {
  if (!pagination) return null;
  const { currentPage, totalPages, hasPrevPage, hasNextPage } =
    pagination;
  return (
    <Pagination
      label="Group pages"
      page={Number(currentPage)}
      totalPages={Number(totalPages)}
      loading={loading}
      hasPrevious={hasPrevPage}
      hasNext={hasNextPage}
      onChange={onChange}
    />
  );
}
