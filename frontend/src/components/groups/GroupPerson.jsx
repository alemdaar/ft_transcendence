import { useState } from "react";
import { UserRound } from "lucide-react";
import { Link } from "react-router-dom";

export default function GroupPerson({ profile, profileLink, date, dateLabel, isCurrentUser = false, showAvatar = isCurrentUser, wrapName = false, children }) {
  const [failedAvatar, setFailedAvatar] = useState(null);
  const avatar = showAvatar ? profile?.avatar : null;
  const profileName = profile?.name?.trim();
  const name = profileName || "Unknown user";
  const initials = profileName && profileName !== "Unknown user"
    ? profileName.split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join("").toUpperCase()
    : null;
  const timestamp = new Date(date);
  const nameClass = `text-sm font-semibold text-fg ${wrapName ? "min-w-0 wrap-anywhere" : "truncate"}`;
  return (
    <div className="flex min-w-0 items-center gap-3">
      {avatar && avatar !== failedAvatar ? (
        <img src={avatar} alt="" className="size-10 shrink-0 rounded-full object-cover" onError={() => setFailedAvatar(avatar)} />
      ) : (
        <span aria-hidden="true" className={`grid size-10 shrink-0 place-items-center rounded-full text-sm font-bold ${isCurrentUser ? "bg-selected text-highlight" : "bg-soft text-muted"}`}>
          {initials || <UserRound size={18} />}
        </span>
      )}
      <div className="min-w-0">
        <div className={`flex min-w-0 items-baseline gap-1.5 ${wrapName ? "flex-wrap" : ""}`}>
          {profileLink ? (
            <Link {...profileLink} dir="auto" className={`${nameClass} rounded-sm hover:text-highlight hover:underline`} title={name}>{name}</Link>
          ) : (
            <p dir="auto" className={nameClass} title={name}>{name}</p>
          )}
          {isCurrentUser && <span className="shrink-0 text-xs text-muted">(You)</span>}
        </div>
        {date && !Number.isNaN(timestamp.getTime()) && (
          <p className="mt-1 text-xs text-muted">
            {dateLabel}{" "}
            <time dateTime={date}>{timestamp.toLocaleDateString()}</time>
          </p>
        )}
        {children}
      </div>
    </div>
  );
}
