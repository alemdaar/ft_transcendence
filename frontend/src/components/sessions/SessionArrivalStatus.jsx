import { Check, Navigation, MapPin } from "lucide-react";

export default function SessionArrivalStatus({ label, onWay, arrived }) {
  const active = arrived ? 2 : onWay ? 1 : 0;
  const status = arrived
    ? "Arrived"
    : onWay
      ? "On the way"
      : "Not on the way yet";
  return (
    <div className="rounded-xl border border-line bg-bg p-4">
      <dt className="text-sm font-semibold">{label}</dt>
      <dd className="mt-3 space-y-4">
        <span
          className={`badge ${active ? "badge-open" : "bg-soft text-muted"}`}
        >
          {status}
        </span>
        <div className="flex items-center" aria-hidden="true">
          {[Check, Navigation, MapPin].map((Icon, index) => (
            <div
              key={index}
              className="flex flex-1 items-center last:flex-none"
            >
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${index <= active ? "bg-selected text-highlight" : "bg-soft text-muted"}`}
              >
                <Icon size={15} />
              </span>
              {index < 2 && (
                <span
                  className={`mx-2 h-px flex-1 ${index < active ? "bg-highlight" : "bg-line"}`}
                />
              )}
            </div>
          ))}
        </div>
      </dd>
    </div>
  );
}
