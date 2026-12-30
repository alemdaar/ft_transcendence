import { useState } from "react";
import Modal from "../ui/Modal";
import Input from "../ui/Input";
import Button from "../ui/Button";
import { claimRequest } from "../../services/studyRequests";
import useFormSubmit from "../../hooks/useFormSubmit";
import { meetupErrors } from "../../utils/requestText";

export default function ClaimMeetupModal({ request, onClose, onClaimed }) {
  const [specificSpot, setSpot] = useState("");
  const [meetTime, setTime] = useState("");
  const { loading, error, errorFor, formProps } = useFormSubmit(
    meetupErrors({ specificSpot, meetTime }),
    async () => {
      const data = await claimRequest(request.id, { specificSpot, meetTime });
      onClaimed(data.session_id);
    },
  );
  return (
    <Modal
      open
      onClose={onClose}
      busy={loading}
      title="Propose a meetup"
      description="Choose a meeting spot and time for this on-site request."
    >
      <form {...formProps} className="space-y-5">
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <fieldset disabled={loading} className="space-y-4">
          <Input
            label="Meeting spot"
            name="specificSpot"
            dir="auto"
            error={errorFor("specificSpot")}
            value={specificSpot}
            onChange={(event) => setSpot(event.target.value)}
            minLength={5}
            maxLength={100}
            placeholder="e.g. In the library"
            required
          />
          <Input
            label="Meeting time"
            name="meetTime"
            error={errorFor("meetTime")}
            type="time"
            value={meetTime}
            onChange={(event) => setTime(event.target.value)}
            required
          />
        </fieldset>
        <div className="flex justify-end gap-3">
          <Button variant="secondary" disabled={loading} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={loading}>
            {loading ? "Submitting…" : "Propose"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
