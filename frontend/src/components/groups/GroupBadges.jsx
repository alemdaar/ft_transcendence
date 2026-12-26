import { Crown, Globe, Lock, MapPin, Shield, UserRound } from "lucide-react";

const roles = {
  OWNER: { label: "Owner", style: "bg-selected text-highlight", icon: Crown },
  ADMIN: { label: "Admin", style: "badge-online", icon: Shield },
  MEMBER: { label: "Member", style: "bg-soft text-muted", icon: UserRound },
};

export function GroupTypeBadge({ type, className = "badge" }) {
  const isTeam = type === "team";
  const Icon = isTeam ? Lock : Globe;
  const style = isTeam ? "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200" : "badge-open";
  return (
    <span className={`${className} ${style}`}>
      <Icon size={13} aria-hidden="true" />
      {isTeam ? "Team" : "General"}
    </span>
  );
}

export function GroupCampusBadge({ campus }) {
  return (
    <span className="badge badge-campus min-w-0 [overflow-wrap:anywhere]">
      <MapPin size={13} className="shrink-0" aria-hidden="true" />
      <bdi>{campus}</bdi>
    </span>
  );
}

export function GroupRoleBadge({ role }) {
  const { label, style, icon: Icon } = roles[role] || roles.MEMBER;
  return (
    <span className={`badge shrink-0 whitespace-nowrap ${style}`}>
      <Icon size={14} aria-hidden="true" />
      {label}
    </span>
  );
}
