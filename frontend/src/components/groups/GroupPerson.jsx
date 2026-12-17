import { useState } from "react";
import { UserRound } from "lucide-react";

export default function GroupPerson({ profile, userId, date, dateLabel }) {
  const [failedAvatar, setFailedAvatar] = useState(null);
  const name = profile?.name || "Unknown user";
  const avatar = profile?.avatar;
  const timestamp = new Date(date);
  return (
    <div className="flex min-w-0 items-center gap-3">
      {avatar && avatar !== failedAvatar ? (
        <img
          src={avatar}
          alt=""
          onError={() => setFailedAvatar(avatar)}
          className="h-10 w-10 shrink-0 rounded-full object-cover"
        />
      ) : (
        <span
          aria-hidden="true"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-soft text-muted"
        >
          <UserRound size={20} />
        </span>
      )}
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-fg" title={name}>
          {name}
        </p>
        {name === "Unknown user" && (
          <p className="text-xs text-muted">User ID: {userId}</p>
        )}
        {!Number.isNaN(timestamp.getTime()) && (
          <p className="mt-1 text-xs text-muted">
            {dateLabel}{" "}
            <time dateTime={date}>{timestamp.toLocaleDateString()}</time>
          </p>
        )}
      </div>
    </div>
  );
}
