export default function SessionMessage({ message, own, sender }) {
  const date = new Date(message.created_at);
  return (
    <li className={`flex ${own ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[85%] rounded-2xl px-4 py-3 ${own ? "bg-selected text-fg" : "bg-soft text-fg"}`}
      >
        <p className="mb-1 text-xs font-semibold text-muted">
          {own ? "You" : sender}
        </p>
        <p className="whitespace-pre-wrap wrap-break-word text-sm">
          {message.text}
        </p>
        {!Number.isNaN(date.getTime()) && (
          <time
            dateTime={message.created_at}
            className="mt-2 block text-xs text-muted"
          >
            {date.toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </time>
        )}
      </div>
    </li>
  );
}
