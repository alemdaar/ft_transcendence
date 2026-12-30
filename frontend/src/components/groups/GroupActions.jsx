import { useRef, useState } from "react";
import Button from "../ui/Button";
import { joinGroup, requestGroupJoin } from "../../services/groups";

export default function GroupActions({ group, onChanged }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  const full = group.type === "team" && group.memberLimit != null && group._count?.members >= group.memberLimit;

  async function handleJoin() {
    if (inFlight.current || full) return;
    inFlight.current = true;
    setLoading(true);
    setError("");
    try {
      const result =
        group.type === "team"
          ? await requestGroupJoin(group.id)
          : await joinGroup(group.id);
      onChanged(
        result?.message ||
          (group.type === "team"
            ? "Join request sent."
            : "Successfully joined the group."),
      );
    } catch (error) {
      setError(error.message || "Could not join the group.");
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-2 sm:items-end">
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <Button className="px-3 py-2" disabled={loading || full} aria-busy={loading} onClick={handleJoin}>
        {loading ? "Submitting…" : full ? "Team full" : group.type === "team" ? "Request to Join" : "Join Now"}
      </Button>
    </div>
  );
}
