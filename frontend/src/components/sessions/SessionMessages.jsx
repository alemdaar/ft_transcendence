import { useRef, useState } from "react";
import { MessageSquare, Send, RefreshCw } from "lucide-react";
import Button from "../ui/Button";
import SessionMessage from "./SessionMessage";
import useSessionMessages from "../../hooks/useSessionMessages";
import { sendSessionMessage } from "../../services/studySessions";

export default function SessionMessages({ request, profiles, userId }) {
  const { messages, loading, error, reload } = useSessionMessages(request.session_id);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const locked = useRef(false);

  async function submit(event) {
    event.preventDefault();
    if (locked.current || !draft.trim()) return;
    locked.current = true;
    setSending(true);
    setSendError("");
    try {
      await sendSessionMessage(request.session_id, draft);
      setDraft("");
      reload();
    } catch (error) {
      setSendError(error.message);
    } finally {
      locked.current = false;
      setSending(false);
    }
  }

  return (
    <section
      aria-labelledby="session-chat-title"
      className="rounded-2xl border border-line bg-surface p-5 sm:p-6"
    >
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2
          id="session-chat-title"
          className="flex items-center gap-2 text-lg font-semibold"
        >
          <MessageSquare size={20} />
          Session chat
        </h2>
        {!error && (
          <Button
            variant="ghost"
            disabled={loading || sending}
            onClick={reload}
            aria-label="Refresh messages"
            title="Refresh messages"
          >
            <RefreshCw size={17} aria-hidden="true" />
          </Button>
        )}
      </div>
      {loading && (
        <p role="status" className="mb-3 text-sm text-muted">
          Loading messages…
        </p>
      )}
      {error && (
        <div role="alert" className="mb-3 space-y-3 text-sm text-danger">
          <p>{error}</p>
          <Button variant="secondary" disabled={sending} onClick={reload}>Try again</Button>
        </div>
      )}
      {!loading && !error && !messages.length && (
        <p className="py-8 text-center text-sm text-muted">
          No messages yet. Start the conversation.
        </p>
      )}
      <ol
        aria-label="Session messages"
        className="max-h-96 space-y-3 overflow-y-auto py-2"
      >
        {messages.map((message) => (
          <SessionMessage
            key={message.id}
            message={message}
            own={Number(message.sender_id) === Number(userId)}
            sender={
              Number(message.sender_id) === Number(request.asker_id)
                ? profiles.asker.name
                : Number(message.sender_id) === Number(request.helper_id)
                  ? profiles.helper.name
                  : "Unknown user"
            }
          />
        ))}
      </ol>
      <form
        onSubmit={submit}
        className="mt-5 space-y-2 border-t border-line pt-4"
      >
        <label htmlFor="session-message" className="block text-sm font-medium">
          Message
        </label>
        <textarea
          id="session-message"
          name="msg"
          value={draft}
          maxLength={500}
          required
          disabled={sending}
          rows={2}
          onChange={(event) => {
            setDraft(event.target.value);
            setSendError("");
          }}
          aria-describedby="message-length"
          className="input resize-y"
          placeholder="Write a message…"
        />
        <div className="flex items-center justify-between gap-3">
          <span id="message-length" className="text-xs text-muted">
            {draft.length}/500
          </span>
          <Button type="submit" disabled={sending || !draft.trim()}>
            <Send size={16} />
            {sending ? "Sending…" : "Send"}
          </Button>
        </div>
        {sendError && (
          <p role="alert" className="text-sm text-danger">
            {sendError}
          </p>
        )}
      </form>
    </section>
  );
}
