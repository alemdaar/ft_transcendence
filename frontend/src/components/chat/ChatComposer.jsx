import { ArrowUp } from "lucide-react";
import { useRef } from "react";
import submitMessageOnEnter from "../../utils/submitMessageOnEnter";
import { cleanText } from "../../utils/textInput";

export default function ChatComposer({ id, draft, maxLength, sending, onChange, onSend, showCount = false }) {
  const locked = useRef(false);
  const message = cleanText(draft);
  const blank = draft.length > 0 && !message;
  const countVisible = showCount || draft.length >= maxLength * 0.9;

  async function submit(event) {
    event.preventDefault();
    if (locked.current || sending || !message || message.length > maxLength) return;
    locked.current = true;
    try {
      await onSend(message);
    } finally {
      locked.current = false;
    }
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      <label htmlFor={id} className="sr-only">Message</label>
      <div className="flex items-end gap-2 rounded-3xl border border-line bg-bg p-2 focus-within:border-highlight">
        <textarea
          id={id}
          dir="auto"
          value={draft}
          onChange={event => onChange(event.target.value)}
          onKeyDown={submitMessageOnEnter}
          maxLength={maxLength}
          rows={2}
          required
          readOnly={sending}
          aria-busy={sending}
          aria-invalid={blank}
          aria-describedby={blank ? `${id}-hint` : countVisible ? `${id}-length` : undefined}
          className="min-w-0 flex-1 resize-none rounded-2xl bg-transparent px-3 py-2 text-sm leading-6 text-fg placeholder:text-muted focus-visible:outline-none"
          placeholder="Write a message…"
        />
        <button
          type="submit"
          disabled={sending || !message}
          aria-label={sending ? "Sending message" : "Send message"}
          className="grid size-10 shrink-0 place-items-center rounded-full bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-40"
        >
          <ArrowUp size={20} aria-hidden="true" />
        </button>
      </div>
      {blank ? (
        <p id={`${id}-hint`} role="status" className="px-2 text-xs text-muted">A message can’t contain only spaces.</p>
      ) : countVisible && (
        <p id={`${id}-length`} className="px-2 text-end text-xs text-muted">{draft.length}/{maxLength}</p>
      )}
    </form>
  );
}
