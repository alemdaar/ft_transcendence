import { useState } from "react";
import { MapPin, UserRound } from "lucide-react";

export default function UserIdentity({ user, compact = false, initialsFallback = false, avatarClassName = "size-10", totalXp, showCityIcon = false }) {
  const [failedImage, setFailedImage] = useState(null);
  const name = user.displayname || user.username || user.email || "Student";
  const showImage = user.avatarUrl && failedImage !== user.avatarUrl;
  const Container = compact ? "span" : "div";
  const avatarStyle = `${avatarClassName} shrink-0 rounded-full`;
  return (
    <Container className="flex min-w-0 items-center gap-3" title={name}>
      {showImage ? (
        <img
          src={user.avatarUrl}
          alt={name}
          onError={() => setFailedImage(user.avatarUrl)}
          className={`${avatarStyle} object-cover ring-2 ring-line`}
        />
      ) : (
        <span
          role="img"
          aria-label={name}
          className={`${avatarStyle} grid place-items-center bg-selected text-xs font-bold text-highlight ring-2 ring-line`}
        >
          {initialsFallback && name !== "Unknown user"
            ? name.trim().split(/\s+/).slice(0, 2).map(part => Array.from(part)[0]).join("").toUpperCase()
            : <UserRound size={initialsFallback ? 16 : 22} aria-hidden="true" />}
        </span>
      )}
      {!compact && (
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{name}</p>
          {(user.campus || totalXp != null) && (
            <p className={`text-xs text-muted ${showCityIcon ? "flex items-center gap-1" : ""}`}>
              {showCityIcon && user.campus && <MapPin size={13} className="shrink-0" aria-hidden="true" />}
              {user.campus}
              {user.campus && totalXp != null && " · "}
              {totalXp != null && `${totalXp.toLocaleString("en")} XP`}
            </p>
          )}
        </div>
      )}
    </Container>
  );
}
