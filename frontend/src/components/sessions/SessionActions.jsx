import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, MapPin, Navigation, X } from "lucide-react";
import Button from "../ui/Button";
import Modal from "../ui/Modal";
import SuccessNotice from "../ui/SuccessNotice";
import {
  acceptMeetup,
  completeSession,
  leaveSession,
  markArrived,
  markOnTheWay,
} from "../../services/studySessions";
import { sessionPermissions } from "../../utils/sessionPermissions";

export default function SessionActions({ request, userId, onUpdated }) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const locked = useRef(false);
  const navigate = useNavigate();
  const permissions = sessionPermissions(request, userId);

  async function run(action) {
    if (locked.current || (action === "completed" && !permissions.canComplete)) return;
    locked.current = true;
    setBusy(action);
    setError("");
    setNotice("");
    try {
      if (action === "accept") {
        await acceptMeetup(request.session_id);
        onUpdated((previous) => ({ ...previous, status: "claimed" }));
        setNotice("Meetup accepted.");
      } else if (action === "on-the-way" || action === "arrived") {
        const result = await (
          action === "arrived" ? markArrived : markOnTheWay
        )(request.session_id);
        const field =
          permissions.role + (action === "arrived" ? "_arrived" : "_on_way");
        const meetup = result?.succes?.meetup ?? result?.succes;
        const flags = {};
        for (const key of [
          "asker_on_way",
          "asker_arrived",
          "helper_on_way",
          "helper_arrived",
        ]) {
          if (typeof meetup?.[key] === "boolean") flags[key] = meetup[key];
        }
        onUpdated((previous) => ({
          ...previous,
          meetup: { ...previous.meetup, ...flags, [field]: true },
        }));
        setNotice(
          action === "arrived"
            ? "You marked yourself as arrived."
            : "You are on the way.",
        );
      } else if (action === "completed") {
        await completeSession(request.session_id);
        onUpdated((previous) => ({ ...previous, status: "completed" }));
        setNotice("Session completed.");
      } else if (action === "leaveit") {
        await leaveSession(request.session_id);
        navigate("/study-request?tab=activity", { replace: true });
      }
      setConfirmation("");
    } catch (error) {
      setError(error.message);
    } finally {
      locked.current = false;
      setBusy("");
    }
  }

  return (
    <section aria-label="Session actions" className="space-y-4">
      {notice && (
        <SuccessNotice message={notice} onDismiss={() => setNotice("")} />
      )}
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-danger-line bg-danger-soft p-3 text-sm text-danger"
        >
          {error}
        </p>
      )}
      {!permissions.participant && (
        <p className="text-sm text-muted">
          Sign in as a session participant to use these actions.
        </p>
      )}
      {permissions.waitingForAcceptance && (
        <p className="text-sm text-muted">
          Waiting for the asker to accept your proposed meetup.
        </p>
      )}
      {request.status === "completed" && (
        <p className="font-medium text-success">This session is complete.</p>
      )}
      <div className="flex flex-wrap gap-3">
        {permissions.canAccept && (
          <Button disabled={Boolean(busy)} onClick={() => run("accept")}>
            <Check size={16} />
            {busy === "accept" ? "Accepting…" : "Accept proposal"}
          </Button>
        )}
        {permissions.canTravel && (
          <>
            <Button
              variant="secondary"
              disabled={
                Boolean(busy) || permissions.onWay || permissions.arrived
              }
              onClick={() => run("on-the-way")}
            >
              <Navigation size={16} />
              {permissions.onWay ? "On the way" : "I’m on the way"}
            </Button>
            <Button
              disabled={
                Boolean(busy) || !permissions.onWay || permissions.arrived
              }
              onClick={() => run("arrived")}
            >
              <MapPin size={16} />
              {permissions.arrived ? "Arrived" : "I’ve arrived"}
            </Button>
          </>
        )}
        {permissions.canComplete && (
          <Button
            disabled={Boolean(busy)}
            onClick={() => setConfirmation("completed")}
          >
            <Check size={16} />
            Mark completed
          </Button>
        )}
        {permissions.canLeave && (
          <Button
            variant="danger"
            disabled={Boolean(busy)}
            onClick={() => setConfirmation("leaveit")}
          >
            <X size={16} />
            {permissions.canAccept ? "Decline proposal" : "Cancel session"}
          </Button>
        )}
      </div>
      <Modal
        open={Boolean(confirmation)}
        onClose={() => setConfirmation("")}
        busy={Boolean(busy)}
        title={
          confirmation === "leaveit"
            ? permissions.canAccept
              ? "Decline this proposal?"
              : "Cancel this session?"
            : "Complete this session?"
        }
      >
        <p className="mb-6 text-sm text-muted">
          {confirmation === "leaveit"
            ? permissions.canAccept
              ? "The proposal will be declined and your request will return to the live feed."
              : "The request will reopen and the assigned helper will be removed."
            : "Confirm that your study session is finished."}
        </p>
        {error && (
          <p role="alert" className="mb-4 text-sm text-danger">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-3">
          <Button
            variant="secondary"
            disabled={Boolean(busy)}
            onClick={() => setConfirmation("")}
          >
            Back
          </Button>
          <Button
            variant={confirmation === "leaveit" ? "danger" : "primary"}
            disabled={Boolean(busy)}
            onClick={() => run(confirmation)}
          >
            {busy
              ? "Saving…"
              : confirmation === "leaveit" && permissions.canAccept
                ? "Decline proposal"
                : "Confirm"}
          </Button>
        </div>
      </Modal>
    </section>
  );
}
