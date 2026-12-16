import Button from "../ui/Button";

export default function StudyRequestPagination({ page, totalPages, onChange }) {
  if (totalPages <= 1) return null;

  return (
    <nav aria-label="Study request pages" className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
      <p className="text-xs text-muted" aria-live="polite">Page {page} of {totalPages}</p>
      <div className="flex gap-2">
        <Button variant="secondary" onClick={() => onChange(page - 1)} disabled={page === 1}>
          Previous
        </Button>
        <Button variant="secondary" onClick={() => onChange(page + 1)} disabled={page === totalPages}>
          Next
        </Button>
      </div>
    </nav>
  );
}
