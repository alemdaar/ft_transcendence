const formatTime = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });

export default function ChatMessage({ content, sentAt, own, sender }) {
  const date = sentAt ? new Date(sentAt) : null;
  const hasTime = date && !Number.isNaN(date.getTime());

  return (
    <li className={`flex ${own ? "justify-end" : "justify-start"}`}>
      <div className={`max-w-[85%] space-y-1 ${own ? "text-right" : "text-left"}`}>
        <p className="sr-only">{own ? "You" : sender}</p>
        <p dir="auto" className={`rounded-2xl px-4 py-2 whitespace-pre-wrap wrap-anywhere text-sm leading-6 ${own ? "bg-blue-600 text-white" : "bg-soft text-fg"}`}>
          {content}
        </p>
        {hasTime && (
          <time dateTime={sentAt} className="block px-1 text-[11px] leading-4 tabular-nums text-muted">{formatTime.format(date)}</time>
        )}
      </div>
    </li>
  );
}
