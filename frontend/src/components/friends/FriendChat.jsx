import { useEffect, useState } from "react";
import useAuth from "../../hooks/useAuth";
import { getFriendMessages, sendFriendMessage } from "../../services/friends";
import Button from "../ui/Button";
import ChatComposer from "../chat/ChatComposer";
import ChatMessage from "../chat/ChatMessage";
import ChatThread from "../chat/ChatThread";

function mergeMessages(current, added) {
  return [...new Map([...current, ...added].map(message => [message.id, message])).values()]
    .sort((first, second) => first.id - second.id);
}

export default function FriendChat({ friendshipId, friend, onUnavailable }) {
  const { user, socket } = useAuth();
  const [messages, setMessages] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState("");
  const [sendError, setSendError] = useState("");
  const [error, setError] = useState("");
  const [olderCursor, setOlderCursor] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    getFriendMessages(friendshipId, cursor, controller.signal).then(({ messages: page }) => {
      if (controller.signal.aborted) return;
      setMessages(current => mergeMessages(current, page));
      setLoaded(true);
      setOlderCursor(page.length === 50 ? page.at(-1).id : null);
    }).catch(error => {
      if (!controller.signal.aborted) {
        if (error.status === 404) onUnavailable();
        else setError(error.message);
      }
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [friendshipId, cursor, attempt, onUnavailable]);

  useEffect(() => {
    if (!socket) return;
    function receive(message) {
      if (message.friendshipId === friendshipId) setMessages(current => mergeMessages(current, [message]));
    }
    let disconnected = false;
    let controller;
    function disconnect() {
      disconnected = true;
      controller?.abort();
    }
    function reconnect() {
      if (!disconnected) return;
      disconnected = false;
      controller = new AbortController();
      const { signal } = controller;
      getFriendMessages(friendshipId, null, signal).then(({ messages: latest }) => {
        if (!signal.aborted) setMessages(current => mergeMessages(current, latest));
      }).catch(error => {
        if (!signal.aborted && error.status === 404) onUnavailable();
      });
    }
    socket.on("message:new", receive);
    socket.on("disconnect", disconnect);
    socket.on("connect", reconnect);
    return () => {
      controller?.abort();
      socket.off("message:new", receive);
      socket.off("disconnect", disconnect);
      socket.off("connect", reconnect);
    };
  }, [socket, friendshipId, onUnavailable]);

  async function send(content) {
    setSending(true);
    setSendError("");
    try {
      const { message } = await sendFriendMessage(friendshipId, content);
      setMessages(current => mergeMessages(current, [message]));
      setDraft("");
    } catch (error) {
      if (error.status === 404) onUnavailable();
      else setSendError(error.message);
    } finally {
      setSending(false);
    }
  }

  function load(before) {
    setError("");
    setLoading(true);
    setCursor(before);
    setAttempt(value => value + 1);
  }

  return (
    <section aria-label="Conversation" className="flex min-h-0 flex-1 flex-col gap-3">
      {olderCursor && <Button variant="secondary" className="self-center" disabled={loading} onClick={() => load(olderCursor)}>Load older messages</Button>}
      {loading && <p role="status" className="text-sm text-muted">Loading messages…</p>}
      {loaded && messages.length === 0 && <p className="text-center text-sm text-muted">No messages yet.</p>}
      <ChatThread label="Messages" latestId={messages.at(-1)?.id} className="flex-1 overscroll-contain pe-2">
        {messages.map(message => (
          <ChatMessage key={message.id} own={message.senderId === user.id} sender={friend.username} content={message.content} sentAt={message.createdAt} />
        ))}
      </ChatThread>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {!loading && !loaded && <Button variant="secondary" onClick={() => load(null)}>Try again</Button>}
      <div className="shrink-0">
        <ChatComposer
          id="friend-message" draft={draft} maxLength={2000} sending={sending}
          onChange={value => {
            setDraft(value);
            setSendError("");
          }}
          onSend={send}
        />
        {sendError && <p role="alert" className="mt-2 text-sm text-danger">{sendError}</p>}
      </div>
    </section>
  );
}
