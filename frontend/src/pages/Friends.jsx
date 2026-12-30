import { ArrowUpRight, Inbox, MessageCircle, Search, Send, Users } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Link, useLocation, useOutletContext, useSearchParams } from "react-router-dom";
import UserIdentity from "../components/auth/UserIdentity";
import Button from "../components/ui/Button";
import Input from "../components/ui/Input";
import SectionTabs from "../components/ui/SectionTabs";
import FriendRequestAction from "../components/friends/FriendRequestAction";
import useAuth from "../hooks/useAuth";
import { searchUsers } from "../services/profile";
import { isSearchable, limitSearch, maxSearchWords, maxSearchLength, normalizeSearch } from "../utils/search";
import { acceptFriendRequest, cancelFriendRequest, declineFriendRequest, getFriends, getFriendLists, sendFriendRequest } from "../services/friends";

const friendTabs = [
  { value: "friends", label: "My Friends", icon: Users },
  { value: "incoming", label: "Incoming Requests", mobileLabel: "Incoming", icon: Inbox },
  { value: "outgoing", label: "Outgoing Requests", mobileLabel: "Outgoing", icon: Send },
];

function SearchResults({ query, friendsSearch, lists, busy, onSend }) {
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    searchUsers(query, controller.signal)
      .then(users => {
        if (!controller.signal.aborted) setResult({ users });
      })
      .catch(error => {
        if (!controller.signal.aborted) setResult({ error: error.message });
      });
    return () => controller.abort();
  }, [query, attempt]);

  if (!result) return <p role="status" className="card text-sm text-muted">Searching for users…</p>;
  if (result.error) {
    return (
      <div className="card space-y-3">
        <p role="alert" className="text-sm text-danger">{result.error}</p>
        <Button variant="secondary" onClick={() => {
          setResult(null);
          setAttempt(value => value + 1);
        }}>Try again</Button>
      </div>
    );
  }
  if (!result.users.length) return <p role="status" className="card text-sm text-muted">No matching users.</p>;

  return (
    <ul aria-label="Search results" className="card divide-y divide-line">
      {result.users.map(user => (
        <li key={user.id} className="flex min-w-0 items-center gap-2 py-1">
          <Link to={`/profile/${user.id}`} state={{ friendsSearch }} className="flex min-h-16 min-w-0 flex-1 items-center gap-3 rounded-lg px-2 py-3 hover:bg-soft">
            <span aria-hidden="true"><UserIdentity user={user} compact initialsFallback /></span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold wrap-anywhere" dir="auto">{user.displayname || user.username}</p>
              {user.displayname && <p className="text-xs text-muted wrap-anywhere"><bdi>@{user.username}</bdi></p>}
            </div>
            <ArrowUpRight size={17} className="hidden shrink-0 text-muted sm:block" aria-hidden="true" />
          </Link>
          <FriendRequestAction userId={user.id} lists={lists} busy={busy} onSend={() => onSend(user)} />
        </li>
      ))}
    </ul>
  );
}

function UserSearchForm({ query, onSearch, onClear }) {
  const [error, setError] = useState("");
  const input = useRef(null);

  useEffect(() => {
    if (query) input.current.value = query;
  }, [query]);

  function submit(event) {
    event.preventDefault();
    const next = normalizeSearch(input.current.value);
    if (!isSearchable(next)) {
      setError("Enter at least 2 characters, excluding spaces.");
      input.current.focus();
      return;
    }
    setError("");
    if (next !== query) onSearch(next);
  }

  function edit(field) {
    const next = limitSearch(field.value);
    if (next !== field.value) field.value = next;
    setError("");
    if (next.trim() !== query) onClear();
  }

  return (
    <form role="search" onSubmit={submit} className="flex items-start gap-3">
      <div className="relative min-w-0 flex-1">
        <Search size={18} aria-hidden="true" className="pointer-events-none absolute start-3.5 top-3.5 text-muted" />
        <Input
          ref={input}
          aria-label="Search users"
          name="q"
          type="search"
          enterKeyHint="search"
          defaultValue={query}
          title={`Up to ${maxSearchWords} words and ${maxSearchLength} characters.`}
          placeholder="Search by username or display name"
          error={error}
          className="filter-input min-h-11 ps-10"
          onCompositionEnd={event => edit(event.currentTarget)}
          onChange={event => {
            if (!event.nativeEvent.isComposing) edit(event.currentTarget);
          }}
        />
      </div>
      <Button type="submit" className="min-h-11 shrink-0">Search</Button>
    </form>
  );
}

function FriendList({ label, icon: Icon, rows, empty, friendsSearch, children }) {
  if (rows.length === 0) {
    return (
      <div role="status" className="card grid justify-items-center gap-3 py-8 text-center sm:py-10">
        <span className="grid size-10 place-items-center rounded-xl bg-selected text-highlight">
          <Icon size={20} aria-hidden="true" />
        </span>
        <p className="text-sm font-semibold">{empty}</p>
      </div>
    );
  }

  return (
    <ul aria-label={label} className="card divide-y divide-line">
      {rows.map(({ id, user }) => (
        <li key={id} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <Link to={`/profile/${user.id}`} state={{ friendsSearch }} className="min-w-0 rounded-lg hover:text-highlight">
            <UserIdentity user={user} />
            {typeof user.online === "boolean" && (
              <span className={`ms-13 text-xs ${user.online ? "text-highlight" : "text-muted"}`}>{user.online ? "Online" : "Offline"}</span>
            )}
          </Link>
          {children?.(id)}
        </li>
      ))}
    </ul>
  );
}

export default function Friends() {
  const [params, setParams] = useSearchParams();
  const { search, state } = useLocation();
  const { headerControls } = useOutletContext();
  const tabsId = useId();
  const view = params.get("view");
  const tab = friendTabs.find(item => item.value === view) ?? friendTabs[0];
  const query = limitSearch(params.get("q")).trim();
  const [lists, setLists] = useState(null);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);
  const { socket } = useAuth();

  useEffect(() => {
    if (!socket) return;
    let timer;
    let controller;
    let disconnected = false;
    // B1 only sends the user ID. Batch bursts and refresh just the accepted list.
    function presenceChanged() {
      if (timer) return;
      timer = setTimeout(async () => {
        timer = null;
        controller?.abort();
        const current = new AbortController();
        controller = current;
        try {
          const friends = await getFriends(current.signal);
          if (!current.signal.aborted) setLists(previous => previous && { ...previous, friends });
        } catch {
          // Keep the last known presence until the next event or reconnect.
        }
      }, 500);
    }
    function removed({ friendshipId }) {
      setLists(previous => previous && {
        ...previous,
        friends: previous.friends.filter(row => row.friendshipId !== friendshipId),
      });
    }
    function disconnect() { disconnected = true; }
    function reconnect() {
      if (disconnected) setRevision(value => value + 1);
      disconnected = false;
    }
    socket.on("presence:changed", presenceChanged);
    socket.on("disconnect", disconnect);
    socket.on("connect", reconnect);
    socket.on("friendship:removed", removed);
    return () => {
      clearTimeout(timer);
      controller?.abort();
      socket.off("presence:changed", presenceChanged);
      socket.off("disconnect", disconnect);
      socket.off("connect", reconnect);
      socket.off("friendship:removed", removed);
    };
  }, [socket, revision]);

  useEffect(() => {
    const controller = new AbortController();
    getFriendLists(controller.signal).then(data => {
      if (!controller.signal.aborted) {
        setLists(data);
        setLoadError("");
      }
    }).catch(error => {
      if (!controller.signal.aborted) setLoadError(error.message);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [revision]);

  function reload() {
    setLoading(true);
    setLoadError("");
    setRevision(value => value + 1);
  }

  async function mutate(action, update) {
    if (busy || loading) return;
    setBusy(true);
    setActionError("");
    try {
      const result = await action();
      if (update) setLists(current => update(current, result));
      else reload();
    } catch (error) {
      setActionError(error.message);
      if (error.status === 404 || error.status === 409) reload();
    } finally {
      setBusy(false);
    }
  }

  function sendRequest(receiver) {
    return mutate(() => sendFriendRequest(receiver.id), (current, { friendship }) => ({
      ...current,
      outgoing: [
        { id: friendship.id, createdAt: friendship.createdAt, receiver },
        ...current.outgoing.filter(row => row.id !== friendship.id),
      ],
    }));
  }

  function dismissRequest(id, direction) {
    const action = direction === "incoming" ? declineFriendRequest : cancelFriendRequest;
    return mutate(() => action(id), current => ({
      ...current,
      [direction]: current[direction].filter(row => row.id !== id),
    }));
  }

  const actionsDisabled = busy || loading || Boolean(loadError);

  function changeView(value) {
    if (value === tab.value) return;
    const next = new URLSearchParams(params);
    if (value === "friends") next.delete("view");
    else next.set("view", value);
    setParams(next);
  }

  function clearSearch() {
    if (!params.has("q")) return;
    const next = new URLSearchParams(params);
    next.delete("q");
    setParams(next, { replace: true });
  }

  return (
    <div className="min-w-0 space-y-5">
      <div className="flex min-h-12 items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-[36px]">Friends</h1>
        {headerControls}
      </div>
      <SectionTabs id={tabsId} label="Friends views" tabs={friendTabs} value={tab.value} onChange={changeView} variant="navigation" className="md:[--tab-width:11rem]" />
      {state?.conversationUnavailable && <p role="status" className="card text-sm text-muted">This conversation is no longer available.</p>}
      <div id={`${tabsId}-${tab.value}-panel`} role="tabpanel" aria-labelledby={`${tabsId}-${tab.value}-tab`} className="space-y-4">
        {tab.value === "friends" && (
          <>
            <UserSearchForm query={query} onSearch={q => setParams({ q })} onClear={clearSearch} />
            {isSearchable(query) && (
              <SearchResults key={`results-${query}`} query={query} friendsSearch={search} lists={lists} busy={actionsDisabled} onSend={sendRequest} />
            )}
          </>
        )}
        {actionError && <p role="alert" className="card text-sm text-danger">{actionError}</p>}
        {loadError && (
          <div className="card space-y-3">
            <p role="alert" className="text-sm text-danger">{loadError}</p>
            <Button variant="secondary" onClick={reload}>Try again</Button>
          </div>
        )}
        {loading && <p role="status" className="text-sm text-muted">Loading friends and requests…</p>}
        {lists && tab.value === "incoming" && (
          <FriendList label={tab.label} icon={tab.icon} empty="No incoming requests." friendsSearch={search} rows={lists.incoming.map(row => ({ id: row.id, user: row.sender }))}>
            {id => (
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" disabled={actionsDisabled} onClick={() => dismissRequest(id, "incoming")}>Decline</Button>
                <Button disabled={actionsDisabled} onClick={() => mutate(() => acceptFriendRequest(id))}>Accept</Button>
              </div>
            )}
          </FriendList>
        )}
        {lists && tab.value === "outgoing" && (
          <FriendList label={tab.label} icon={tab.icon} empty="No outgoing requests." friendsSearch={search} rows={lists.outgoing.map(row => ({ id: row.id, user: row.receiver }))}>
            {id => <Button variant="secondary" disabled={actionsDisabled} onClick={() => dismissRequest(id, "outgoing")}>Cancel request</Button>}
          </FriendList>
        )}
        {lists && tab.value === "friends" && (
          <section aria-labelledby={`${tabsId}-friends-list-title`} className="space-y-3">
            <h2 id={`${tabsId}-friends-list-title`} className="text-lg font-bold">List of friends</h2>
            <FriendList label="List of friends" icon={tab.icon} empty="No friends yet." friendsSearch={search} rows={lists.friends.map(row => ({ id: row.friendshipId, user: row.friend }))}>
              {id => (
                <Link to={`/friends/${id}/chat`} state={{ friendsSearch: search }} className="btn-secondary min-h-10">
                  <MessageCircle size={16} aria-hidden="true" /> Message
                </Link>
              )}
            </FriendList>
          </section>
        )}
      </div>
    </div>
  );
}
