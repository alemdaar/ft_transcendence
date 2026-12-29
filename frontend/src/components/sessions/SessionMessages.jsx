import { useRef, useState } from "react";
import { MessageSquare, RefreshCw } from "lucide-react";
import Button from "../ui/Button";
import ChatComposer from "../chat/ChatComposer";
import ChatMessage from "../chat/ChatMessage";
import ChatThread from "../chat/ChatThread";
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
      <ChatThread label="Session messages" latestId={messages.at(-1)?.id} className="max-h-96 pe-2">
        {messages.map((message) => (
          <ChatMessage
            key={message.id}
            content={message.text}
            sentAt={message.created_at}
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
      </ChatThread>
      <div className="mt-5 space-y-2">
        <ChatComposer
          id="session-message"
          draft={draft}
          maxLength={500}
          sending={sending}
          showCount
          onChange={value => {
            setDraft(value);
            setSendError("");
          }}
          onSubmit={submit}
        />
        {sendError && (
          <p role="alert" className="text-sm text-danger">
            {sendError}
          </p>
        )}
      </div>
    </section>
  );
}
