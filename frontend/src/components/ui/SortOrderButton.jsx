import { ArrowDownUp, ArrowDownWideNarrow, ArrowUpWideNarrow } from "lucide-react";
import Button from "./Button";

export default function SortOrderButton({ sort, onChange, subject, compactOnMobile = false, className = "" }) {
  const oldestFirst = sort === "oldest";
  const label = oldestFirst ? "Oldest first" : "Newest first";
  const Icon = compactOnMobile ? (oldestFirst ? ArrowUpWideNarrow : ArrowDownWideNarrow) : ArrowDownUp;

  return (
    <Button
      variant="secondary"
      className={`min-h-11 min-w-0 justify-start px-3 py-2 text-start font-medium ring-inset ${compactOnMobile ? "max-sm:size-11 max-sm:justify-center max-sm:p-0" : ""} ${className}`}
      aria-label={`Sort ${subject}: ${label}`}
      onClick={() => onChange(oldestFirst ? "" : "oldest")}
    >
      <Icon size={16} aria-hidden="true" className="shrink-0 text-muted" />
      <span className={compactOnMobile ? "hidden sm:inline" : undefined}>{label}</span>
    </Button>
  );
}
