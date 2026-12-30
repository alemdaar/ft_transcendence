import { ArrowLeft } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useOutletContext, useParams } from "react-router-dom";
import UserIdentity from "../components/auth/UserIdentity";
import FriendChat from "../components/friends/FriendChat";
import Button from "../components/ui/Button";
import useAuth from "../hooks/useAuth";
import { getFriends } from "../services/friends";

function Conversation({ friendshipId, returnToProfile, friendsSearch }) {
  const { socket } = useAuth();
  const { headerControls } = useOutletContext();
  const navigate = useNavigate();
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const friend = result?.friend;
  const backToProfile = returnToProfile && friend;

  const onUnavailable = useCallback(() => {
    navigate({ pathname: "/friends", search: friendsSearch }, {
      replace: true,
      state: { conversationUnavailable: true },
    });
  }, [friendsSearch, navigate]);

  useEffect(() => {
    if (!socket) return;
    function removed(event) {
      if (event.friendshipId === friendshipId) onUnavailable();
    }
    socket.on("friendship:removed", removed);
    return () => { socket.off("friendship:removed", removed); };
  }, [socket, friendshipId, onUnavailable]);

  useEffect(() => {
    const controller = new AbortController();
    getFriends(controller.signal).then(friends => {
      if (!controller.signal.aborted) {
        setResult({ friend: friends.find(row => row.friendshipId === friendshipId)?.friend });
      }
    }).catch(error => {
      if (!controller.signal.aborted) setResult({ error: error.message });
    });
    return () => controller.abort();
  }, [friendshipId, attempt]);

  return (
    <div className="mx-auto flex h-[calc(100dvh-8rem-env(safe-area-inset-bottom,0px))] w-full max-w-3xl flex-col gap-3 py-3 sm:gap-4 lg:h-dvh lg:py-6">
      <header className="flex min-h-14 shrink-0 items-center gap-2 border-b border-line pb-3 sm:gap-4">
        <Link
          to={backToProfile ? `/profile/${friend.id}` : { pathname: "/friends", search: friendsSearch }}
          state={backToProfile && friendsSearch !== undefined ? { friendsSearch } : undefined}
          className="theme-toggle grid size-10 shrink-0 place-items-center"
          title={backToProfile ? "Back to Profile" : "Back to Friends"}
        >
          <ArrowLeft size={16} aria-hidden="true" className="rtl:rotate-180" />
          <span className="sr-only">{backToProfile ? "Back to Profile" : "Back to Friends"}</span>
        </Link>
        <h1 className="min-w-0 flex-1 text-lg font-bold tracking-tight sm:text-xl">
          {friend ? (
            <Link
              to={`/profile/${friend.id}`}
              state={{ chatFriendshipId: friendshipId, friendsSearch }}
              className="inline-flex max-w-full items-center gap-3 rounded-lg hover:text-highlight"
              aria-label={`View ${friend.username}'s profile`}
            >
              <span aria-hidden="true" className="shrink-0"><UserIdentity user={friend} compact /></span>
              <bdi className="truncate">{friend.username}</bdi>
            </Link>
          ) : "Messages"}
        </h1>
        {headerControls}
      </header>
      {!result ? (
        <p role="status" className="card text-sm text-muted">Loading conversation…</p>
      ) : result.error ? (
        <div className="card space-y-3">
          <p role="alert" className="text-sm text-danger">{result.error}</p>
          <Button variant="secondary" onClick={() => {
            setResult(null);
            setAttempt(value => value + 1);
          }}>Try again</Button>
        </div>
      ) : friend ? (
        <FriendChat friendshipId={friendshipId} friend={friend} onUnavailable={onUnavailable} />
      ) : (
        <p role="status" className="card text-sm text-muted">This conversation is no longer available.</p>
      )}
    </div>
  );
}

export default function FriendConversation() {
  const { friendshipId } = useParams();
  const { state } = useLocation();
  const id = Number(friendshipId);
  if (!/^[1-9]\d*$/.test(friendshipId) || id > 2147483647) {
    return <Link to="/friends" className="btn-secondary">Back to Friends</Link>;
  }
  return (
    <Conversation
      key={id}
      friendshipId={id}
      returnToProfile={state?.returnToProfile === true}
      friendsSearch={typeof state?.friendsSearch === "string" ? state.friendsSearch : undefined}
    />
  );
}
