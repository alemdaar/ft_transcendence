import { UserRoundPlus } from "lucide-react";
import Button from "../ui/Button";

export default function FriendRequestAction({ userId, lists, sent, busy, onSend }) {
  const id = Number(userId);
  let status;
  if (lists?.friends.some(row => row.friend.id === id)) status = "Friends";
  else if (sent || lists?.outgoing.some(row => row.receiver.id === id)) status = "Request sent";
  else if (lists?.incoming.some(row => row.sender.id === id)) status = "Incoming request";

  if (status) {
    return <span role="status" className="badge whitespace-nowrap bg-soft text-muted">{status}</span>;
  }

  return (
    <Button variant="secondary" className="min-h-10 shrink-0 whitespace-nowrap px-3" disabled={busy || !lists} onClick={() => onSend(id)}>
      <UserRoundPlus size={16} aria-hidden="true" />
      Add Friend
    </Button>
  );
}
