import { ArrowLeft, MessageCircle, UserRoundMinus } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, Navigate, useLocation, useOutletContext, useParams } from "react-router-dom";
import ProfileProgress from "../components/auth/ProfileProgress";
import UserIdentity from "../components/auth/UserIdentity";
import FriendRequestAction from "../components/friends/FriendRequestAction";
import Button from "../components/ui/Button";
import Modal from "../components/ui/Modal";
import useAuth from "../hooks/useAuth";
import useStudyProgress from "../hooks/useStudyProgress";
import { getUserProfile } from "../services/profile";
import { getProfileFriendLists, removeFriend, sendFriendRequest } from "../services/friends";
import { progressReads } from "../services/readCache";

function ProfileFriendAction({ userId }) {
  const { state } = useLocation();
  const { socket } = useAuth();
  const [lists, setLists] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [removingId, setRemovingId] = useState(null);
  const [removing, setRemoving] = useState(false);
  const friendship = lists?.friends.find(row => row.friend.id === userId);

  useEffect(() => {
    if (!socket) return;
    function removed({ friendshipId }) {
      setLists(current => current && {
        ...current,
        friends: current.friends.filter(row => row.friendshipId !== friendshipId),
      });
    }
    socket.on("friendship:removed", removed);
    return () => { socket.off("friendship:removed", removed); };
  }, [socket]);

  useEffect(() => {
    const controller = new AbortController();
    getProfileFriendLists(userId, controller.signal)
      .then(data => {
        if (!controller.signal.aborted) setLists(data);
      })
      .catch(error => {
        if (!controller.signal.aborted) setLoadError(error.message);
      });
    return () => controller.abort();
  }, [userId, attempt]);

  function reload() {
    setLists(null);
    setLoadError("");
    setAttempt(value => value + 1);
  }

  async function send(receiverId) {
    if (!lists || sending || sent) return;
    setSending(true);
    setError("");
    try {
      await sendFriendRequest(receiverId);
      setSent(true);
    } catch (error) {
      setError(error.message);
      if (error.status === 409) reload();
    } finally {
      setSending(false);
    }
  }

  async function confirmRemoval() {
    if (removing || removingId === null) return;
    setRemoving(true);
    setError("");
    try {
      await removeFriend(removingId);
      setLists(current => current && {
        ...current,
        friends: current.friends.filter(row => row.friendshipId !== removingId),
      });
      setRemovingId(null);
    } catch (error) {
      setError(error.message);
      if (error.status === 404) {
        setRemovingId(null);
        reload();
      }
    } finally {
      setRemoving(false);
    }
  }

  return (
    <div className="ms-auto min-w-0 space-y-2 text-end">
      {loadError ? (
        <Button variant="secondary" onClick={reload}>Try again</Button>
      ) : friendship ? (
        <div className="flex flex-wrap justify-end gap-2">
          <Link to={`/friends/${friendship.friendshipId}/chat`} state={{ returnToProfile: true, friendsSearch: state?.friendsSearch }} className="btn-secondary size-11 p-0" aria-label="Message" title="Message">
            <MessageCircle size={19} aria-hidden="true" />
          </Link>
          <Button variant="ghost" className="size-11 p-0 text-danger" aria-label="Remove friend" title="Remove friend" onClick={() => {
            setError("");
            setRemovingId(friendship.friendshipId);
          }}><UserRoundMinus size={19} aria-hidden="true" /></Button>
        </div>
      ) : (
        <FriendRequestAction userId={userId} lists={lists} busy={sending} sent={sent} onSend={send} />
      )}
      {removingId === null && (loadError || error) && <p role="alert" className="max-w-56 text-xs text-danger">{loadError || error}</p>}
      {removingId !== null && (
        <Modal open busy={removing} title="Remove friend?" description="This removes the friendship and permanently deletes your private conversation." onClose={() => setRemovingId(null)}>
          {error && <p role="alert" className="mb-3 text-sm text-danger">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" disabled={removing} onClick={() => setRemovingId(null)}>Cancel</Button>
            <Button variant="danger" disabled={removing} onClick={confirmRemoval}>Remove friend</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function UserProfileContent({ userId }) {
  const [profile, setProfile] = useState(undefined);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const studyProgress = useStudyProgress(profile?.id);

  useEffect(() => {
    const controller = new AbortController();
    progressReads.read(`profile:${userId}`, controller.signal, signal => getUserProfile(userId, signal),
      profile => profile ? 20_000 : 0)
      .then(user => {
        if (!controller.signal.aborted) setProfile(user);
      })
      .catch(error => {
        if (!controller.signal.aborted) setError(error.message || "Could not load the profile.");
      });
    return () => controller.abort();
  }, [userId, attempt]);

  if (error) {
    return (
      <div className="card space-y-3">
        <p role="alert" className="text-sm text-danger">{error}</p>
        <Button variant="secondary" onClick={() => {
          setError("");
          setAttempt(value => value + 1);
        }}>Try again</Button>
      </div>
    );
  }
  if (profile === undefined) return <p role="status" className="card text-sm text-muted">Loading profile…</p>;
  if (profile === null) return <p role="status" className="card text-sm text-muted">Profile not found.</p>;

  return (
    <>
      <div className="card flex flex-wrap items-center gap-3 sm:gap-4">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span aria-hidden="true" className="shrink-0"><UserIdentity user={profile} compact /></span>
          <div className="min-w-0">
            <h1 className="text-xl font-bold tracking-tight wrap-anywhere sm:text-2xl" dir="auto">
              {profile.displayname || profile.username}
            </h1>
            {profile.campus && <p className="mt-0.5 text-sm text-muted" dir="auto">{profile.campus}</p>}
          </div>
        </div>
        <ProfileFriendAction userId={profile.id} />
      </div>
      <ProfileProgress {...studyProgress} />
    </>
  );
}

export default function UserProfile() {
  const { id } = useParams();
  const { state } = useLocation();
  const { user } = useAuth();
  const { headerControls } = useOutletContext();
  const groupId = String(state?.groupId ?? "");
  const fromGroup = /^[1-9]\d*$/.test(groupId) && typeof state?.groupsSearch === "string";
  const joinRequestId = String(state?.groupJoinRequestId ?? "");
  const fromJoinRequest = fromGroup && /^[1-9]\d*$/.test(joinRequestId);
  const fromGroupRequests = typeof state?.groupRequestsSearch === "string";
  const chatId = String(state?.chatFriendshipId ?? "");
  const fromChat = /^[1-9]\d*$/.test(chatId);
  const fromFriends = typeof state?.friendsSearch === "string";
  const backTo = fromChat ? `/friends/${chatId}/chat`
    : fromJoinRequest ? `/groups/${groupId}?tab=requests#join-request-${joinRequestId}`
    : fromGroup ? `/groups/${groupId}`
    : fromGroupRequests ? { pathname: "/groups", search: state.groupRequestsSearch }
    : fromFriends ? { pathname: "/friends", search: state.friendsSearch } : "/leaderboard";
  const backState = fromChat ? { friendsSearch: state.friendsSearch }
    : fromGroup ? { groupsSearch: state.groupsSearch } : undefined;
  const backLabel = fromChat ? "Back to Chat" : fromGroup ? "Back to Group"
    : fromGroupRequests ? "Back to Incoming Requests" : fromFriends ? "Back to Friends" : "Back to Leaderboard";
  const validId = /^[1-9]\d*$/.test(id) && Number(id) <= 2147483647;
  if (validId && String(user.id) === id) return <Navigate to="/profile" replace />;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex min-h-12 items-center justify-between gap-3">
        <Link to={backTo} state={backState} className="btn-ghost gap-2 px-0">
          <ArrowLeft size={16} aria-hidden="true" className="rtl:rotate-180" />
          {backLabel}
        </Link>
        {headerControls}
      </div>
      {validId
        ? <UserProfileContent key={id} userId={id} />
        : <p role="status" className="card text-sm text-muted">Profile not found.</p>}
    </div>
  );
}
