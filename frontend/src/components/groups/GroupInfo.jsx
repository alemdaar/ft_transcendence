import { CalendarDays, MapPin, Users, Video } from "lucide-react";
import Button from "../ui/Button";
import GroupTypeBadge from "./GroupTypeBadge";

export default function GroupInfo({ group, children }) {
  const date = new Date(group.createdAt);
  const members = group._count?.members ?? 0;
  const memberCount = group.memberLimit == null ? members : `${members} / ${group.memberLimit}`;
  const memberLabel = members === 1 && group.memberLimit == null ? "member" : "members";
  const metaItem = "inline-flex min-w-0 items-center gap-1.5 [overflow-wrap:anywhere] md:before:me-1 md:before:size-1 md:before:shrink-0 md:before:rounded-full md:before:bg-line";

  return (
    <div className="space-y-4 p-4 sm:p-6">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <h1 id="group-name" dir="auto" className="min-w-0 self-center text-[22px] leading-tight font-bold tracking-tight [overflow-wrap:anywhere] md:text-[28px]">
          {group.name}
        </h1>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            className="size-11 shrink-0 p-0"
            disabled
            aria-label="Video call (coming soon)"
            title="Group video calls are coming soon"
          >
            <Video size={18} aria-hidden="true" />
          </Button>
          {children}
        </div>
      </div>
      {group.description && (
        <p dir="auto" className="max-w-prose whitespace-pre-wrap text-sm leading-6 text-muted [overflow-wrap:anywhere]">
          {group.description}
        </p>
      )}
      <ul className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-muted sm:text-sm" aria-label="Group information">
        <li><GroupTypeBadge type={group.type} subtle /></li>
        {group.campus && (
          <li className={metaItem}>
            <MapPin size={15} className="shrink-0" aria-hidden="true" />
            <bdi>{group.campus}</bdi>
          </li>
        )}
        <li className={metaItem}>
          <Users size={15} className="shrink-0" aria-hidden="true" />
          <span><bdi>{memberCount}</bdi> {memberLabel}</span>
        </li>
        {group.createdAt && !Number.isNaN(date.getTime()) && (
          <li className={metaItem}>
            <CalendarDays size={15} className="shrink-0" aria-hidden="true" />
            <time dateTime={group.createdAt}>Created {date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</time>
          </li>
        )}
      </ul>
    </div>
  );
}
