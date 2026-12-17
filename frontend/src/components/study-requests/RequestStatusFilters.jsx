import Button from "../ui/Button";

export default function RequestStatusFilters({ statuses, status, onChange }) {
  return (
    <div role="group" aria-label="Request status" className="flex flex-wrap gap-2">
      {statuses.map(value => (
        <Button
          key={value}
          aria-pressed={status === value}
          variant={status === value ? "secondary" : "ghost"}
          onClick={() => onChange(value)}
          className={status === value ? "capitalize text-highlight" : "capitalize"}
        >
          {value}
        </Button>
      ))}
    </div>
  );
}
