import { ChevronLeft, ChevronRight } from "lucide-react";
import Button from "./Button";

function getPageNumbers(page, totalPages) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }
  if (page <= 4) return [1, 2, 3, 4, 5, "end-gap", totalPages];
  if (page >= totalPages - 3) {
    return [1, "start-gap", totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
  }
  return [1, "start-gap", page - 1, page, page + 1, "end-gap", totalPages];
}

export default function Pagination({
  label,
  page,
  totalPages,
  onChange,
  loading = false,
  hasPrevious = page > 1,
  hasNext = page < totalPages,
}) {
  if (totalPages <= 1) return null;

  return (
    <nav
      aria-label={label}
      className="grid grid-cols-[1fr_minmax(0,auto)_1fr] items-center gap-1.5 rounded-2xl border border-line bg-surface p-2 sm:gap-3 sm:px-3"
    >
      <p className="sr-only" aria-live="polite">Page {page} of {totalPages}</p>
      <Button
        variant="secondary"
        className="size-9 justify-self-start rounded-lg p-0 sm:w-auto sm:px-3"
        aria-label="Previous page"
        onClick={() => onChange(page - 1)}
        disabled={loading || !hasPrevious}
      >
        <ChevronLeft size={17} aria-hidden="true" />
        <span className="hidden sm:inline">Previous</span>
      </Button>
      <div className="flex flex-wrap items-center justify-center gap-0.5 sm:gap-1">
        {getPageNumbers(page, totalPages).map((number) =>
          typeof number === "number" ? (
            <Button
              key={number}
              variant={number === page ? "primary" : "ghost"}
              className="min-h-9 min-w-7 rounded-lg px-1.5 py-1 tabular-nums sm:min-w-9"
              aria-label={`Page ${number}`}
              aria-current={number === page ? "page" : undefined}
              disabled={loading}
              onClick={() => onChange(number)}
            >
              {number}
            </Button>
          ) : (
            <span key={number} className="px-1 text-sm text-muted" aria-hidden="true">…</span>
          ),
        )}
      </div>
      <Button
        variant="secondary"
        className="size-9 justify-self-end rounded-lg p-0 sm:w-auto sm:px-3"
        aria-label="Next page"
        onClick={() => onChange(page + 1)}
        disabled={loading || !hasNext}
      >
        <span className="hidden sm:inline">Next</span>
        <ChevronRight size={17} aria-hidden="true" />
      </Button>
    </nav>
  );
}
