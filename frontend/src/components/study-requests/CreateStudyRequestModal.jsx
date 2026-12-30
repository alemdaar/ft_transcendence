import { useState } from "react";
import Button from "../ui/Button";
import RequestTextFields from "./RequestTextFields";
import Modal from "../ui/Modal";
import StudyModeSelector from "./StudyModeSelector";
import { createStudyRequest } from "../../services/studyRequests";
import useFormSubmit from "../../hooks/useFormSubmit";
import { requestTextErrors } from "../../utils/requestText";

export default function CreateStudyRequestModal({ open, onClose, onCreated }) {
  const [topic, setTopic] = useState("");
  const [mode, setMode] = useState("online");
  const [description, setDescription] = useState("");
  const { loading, error, errorFor, formProps, clearErrors } = useFormSubmit(
    requestTextErrors({ topic, description }),
    async () => {
      await createStudyRequest({ topic, mode, description });
      setTopic("");
      setMode("online");
      setDescription("");
      onClose();
      onCreated();
    },
  );

  function closeForm() {
    clearErrors();
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={closeForm}
      busy={loading}
      title="Post a study request"
      description="Tell your peers what you’re working on and how you’d like to meet."
    >
      <form {...formProps} className="space-y-5">
        {error && (
          <p
            role="alert"
            className="rounded-xl border border-danger-line bg-danger-soft p-3 text-sm text-danger"
          >
            {error}
          </p>
        )}
        <fieldset disabled={loading} className="space-y-5 disabled:opacity-70">
          <RequestTextFields
            topic={topic}
            setTopic={setTopic}
            description={description}
            setDescription={setDescription}
            errorFor={errorFor}
          >
            <StudyModeSelector mode={mode} onChange={setMode} />
          </RequestTextFields>
        </fieldset>
        <div className="flex flex-col-reverse gap-3 border-t border-line pt-5 sm:flex-row sm:justify-end">
          <Button variant="secondary" disabled={loading} onClick={closeForm}>
            Cancel
          </Button>
          <Button type="submit" disabled={loading} aria-busy={loading}>
            {loading ? "Posting…" : "Post Request"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
