import { useState } from "react";

const relativeTime = new Intl.RelativeTimeFormat(undefined, { numeric: "auto", style: "short" });

export default function RequestPostedTime({ date }) {
  const [now] = useState(() => Date.now());
  const timestamp = Date.parse(date);
  if (!Number.isFinite(timestamp)) return null;

  const minutes = Math.max(0, Math.floor((now - timestamp) / 60000));
  let label = "Just now";
  if (minutes >= 1440) label = relativeTime.format(-Math.floor(minutes / 1440), "day");
  else if (minutes >= 60) label = relativeTime.format(-Math.floor(minutes / 60), "hour");
  else if (minutes > 0) label = relativeTime.format(-minutes, "minute");

  return <time dateTime={date} title={new Date(timestamp).toLocaleString()} className="text-xs text-muted">{label}</time>;
}
