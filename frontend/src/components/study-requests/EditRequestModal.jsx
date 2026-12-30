import { useState } from "react";
import Modal from "../ui/Modal";
import RequestTextFields from "./RequestTextFields";
import Button from "../ui/Button";
import { editRequest } from "../../services/requestActivity";
import useFormSubmit from "../../hooks/useFormSubmit";
import { requestTextErrors } from "../../utils/requestText";
import { cleanText } from "../../utils/textInput";

export default function EditRequestModal({ request, onClose, onSaved }) {
  const [topic, setTopic] = useState(request.topic);
  const [description, setDescription] = useState(request.description);
  const fields = { topic: cleanText(topic), description: cleanText(description) };
  const unchanged = fields.topic === cleanText(request.topic) && fields.description === cleanText(request.description);
  const { loading, error, errorFor, formProps } = useFormSubmit(
    requestTextErrors(fields),
    async () => {
      const result = await editRequest(request.id, fields);
      onSaved({ ...request, ...fields, ...result?.succes });
    },
    unchanged,
  );
  return (
    <Modal open busy={loading} onClose={onClose} title="Edit study request">
      <form {...formProps} className="space-y-5">
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <fieldset disabled={loading} className="space-y-4">
          <RequestTextFields
            topic={topic}
            setTopic={setTopic}
            description={description}
            setDescription={setDescription}
            errorFor={errorFor}
            editing
          />
        </fieldset>
        <div className="flex justify-end gap-3">
          <Button variant="secondary" disabled={loading} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={loading || unchanged}>
            {loading ? "Saving…" : "Save changes"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
