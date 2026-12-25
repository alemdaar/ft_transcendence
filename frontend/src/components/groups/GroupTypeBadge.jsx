import { Globe, Lock } from "lucide-react";

export default function GroupTypeBadge({ type, subtle = false }) {
  const isTeam = type === "team";
  const Icon = isTeam ? Lock : Globe;
  const style = isTeam ? "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200" : "badge-open";
  return (
    <span className={`badge ${subtle ? "bg-soft font-semibold text-fg" : style}`}>
      <Icon size={13} aria-hidden="true" />
      {isTeam ? "Team" : "General"}
    </span>
  );
}
