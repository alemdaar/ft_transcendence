import { ArrowUp } from "lucide-react";
import submitMessageOnEnter from "../../utils/submitMessageOnEnter";

export default function ChatComposer({ id, draft, maxLength, sending, onChange, onSubmit, showCount = false }) {
  return (
    <form onSubmit={onSubmit} className="space-y-2">
      <label htmlFor={id} className="sr-only">Message</label>
      <div className="flex items-end gap-2 rounded-3xl border border-line bg-bg p-2 focus-within:border-highlight">
        <textarea
          id={id}
          value={draft}
          onChange={event => onChange(event.target.value)}
          onKeyDown={submitMessageOnEnter}
          maxLength={maxLength}
          rows={2}
          required
          disabled={sending}
          aria-describedby={showCount ? `${id}-length` : undefined}
          className="min-w-0 flex-1 resize-none rounded-2xl bg-transparent px-3 py-2 text-sm leading-6 text-fg placeholder:text-muted focus-visible:outline-none"
          placeholder="Write a message…"
        />
        <button
          type="submit"
          disabled={sending || !draft.trim()}
          aria-label={sending ? "Sending message" : "Send message"}
          className="grid size-10 shrink-0 place-items-center rounded-full bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-40"
        >
          <ArrowUp size={20} aria-hidden="true" />
        </button>
      </div>
      {showCount && <p id={`${id}-length`} className="px-2 text-end text-xs text-muted">{draft.length}/{maxLength}</p>}
    </form>
  );
}
