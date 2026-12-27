import { Check, CircleCheck, Clock, Globe, MapPin, UsersRound } from "lucide-react";

const statuses = {
  open: { label: "Open", style: "badge-open", icon: Clock },
  pending: { label: "Pending", style: "badge-team", icon: Clock },
  claimed: { label: "Claimed", style: "badge-online", icon: CircleCheck },
  completed: { label: "Completed", style: "bg-soft text-muted", icon: Check },
};

const modes = {
  online: { label: "Online", style: "badge-online", icon: Globe },
  insite: { label: "On site", style: "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200", icon: UsersRound },
};

export function StudyRequestStatusBadge({ status }) {
  const { label, style, icon: Icon } = statuses[status] || {
    label: status || "Unknown status", style: "bg-soft text-muted", icon: Clock,
  };
  return (
    <span className={`badge ${style}`}>
      <Icon size={13} aria-hidden="true" />
      {label}
    </span>
  );
}

export function StudyRequestModeBadge({ mode, className = "badge" }) {
  if (!mode) return null;
  const { label, style, icon: Icon } = modes[mode] || {
    label: mode, style: "bg-soft text-muted", icon: Globe,
  };
  return (
    <span className={`${className} ${style}`}>
      <Icon size={13} aria-hidden="true" />
      {label}
    </span>
  );
}

export function StudyRequestCampusBadge({ campus }) {
  if (!campus) return null;
  return (
    <span className="badge badge-campus min-w-0 [overflow-wrap:anywhere]">
      <MapPin size={13} className="shrink-0" aria-hidden="true" />
      <bdi>{campus}</bdi>
    </span>
  );
}
