import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Eye, Hand } from "lucide-react";
import Button from "../ui/Button";
import ClaimMeetupModal from "./ClaimMeetupModal";
import { claimRequest } from "../../services/studyRequests";

export default function LiveRequestActions({ request, onDetails, onClaimed }) {
  const [showMeetup, setShowMeetup] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  function openClaimSession(sessionId, status) {
    onClaimed(request.id);
    if (Number.isSafeInteger(sessionId) && sessionId > 0) {
      navigate("/sessions/" + sessionId, {
        state: { studyRequestsSearch: `?tab=activity&scope=iclaimed&status=${status}` },
      });
    }
  }
  function proposed(sessionId) {
    setShowMeetup(false);
    openClaimSession(sessionId, "pending");
  }

  async function claim() {
    if (loading) return;
    if (request.mode === "insite") {
      setShowMeetup(true);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const data = await claimRequest(request.id);
      openClaimSession(data?.session_id, "claimed");
    } catch (error) {
      setError(error.message);
    } finally {
      setLoading(false);
    }
  }
  return (
    <div className="space-y-2">
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" className="min-h-10 px-2 py-2" onClick={() => onDetails(request)}>
          <Eye size={16} aria-hidden="true" />
          Details
        </Button>
        <Button className="ms-auto min-h-10 px-3 py-2" disabled={loading || request.status !== "open"} onClick={claim}>
          <Hand size={16} aria-hidden="true" />
          {loading
            ? "Claiming…"
            : request.mode === "insite"
              ? "Propose"
              : "Claim request"}
        </Button>
      </div>
      {showMeetup && (
        <ClaimMeetupModal
          request={request}
          onClose={() => setShowMeetup(false)}
          onClaimed={proposed}
        />
      )}
    </div>
  );
}
