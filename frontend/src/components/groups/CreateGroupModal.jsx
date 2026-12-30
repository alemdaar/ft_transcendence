import { useState } from "react";
import useFormSubmit from "../../hooks/useFormSubmit";
import { validateGroup } from "../../utils/groupForm";
import Button from "../ui/Button";
import Input from "../ui/Input";
import Modal from "../ui/Modal";
import GroupTypeSelector from "./GroupTypeSelector";
import { createGroup } from "../../services/groups";

export default function CreateGroupModal({ open, onClose, onCreated }) {
  const [type, setType] = useState("general");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [memberLimit, setMemberLimit] = useState("2");
  const group = { name, description, type, memberLimit: Number(memberLimit) };
  const { errorFor, loading, error, formProps, clearErrors } = useFormSubmit(
    validateGroup(group).errors,
    async () => {
      await createGroup(group);
      setName("");
      setDescription("");
      setMemberLimit("2");
      setType("general");
      onClose();
      onCreated();
    },
  );

  function close() {
    clearErrors();
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={close}
      busy={loading}
      title="Create a group"
      description="Start a community or build your project team."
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
        <fieldset disabled={loading} className="space-y-4">
          <GroupTypeSelector type={type} onChange={setType} />
          <Input
            label="Group name"
            id="group-name"
            name="name"
            dir="auto"
            error={errorFor("name")}
            value={name}
            onChange={(event) => setName(event.target.value)}
            minLength={3}
            maxLength={30}
            placeholder="e.g. Minishell team"
            required
          />
          <Input
            label="Description"
            id="group-description"
            name="description"
            dir="auto"
            error={errorFor("description")}
            maxLength={300}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="What is this group about?"
            required
          />
          {type === "team" && (
            <Input
              label="Member limit"
              id="group-limit"
              name="memberLimit"
              error={errorFor("memberLimit")}
              type="number"
              inputMode="numeric"
              min={2}
              max={6}
              step={1}
              value={memberLimit}
              onChange={(event) => setMemberLimit(event.target.value)}
              required
            />
          )}
        </fieldset>
        <div className="flex justify-end gap-3 border-t border-line pt-5">
          <Button variant="secondary" disabled={loading} onClick={close}>
            Cancel
          </Button>
          <Button type="submit" disabled={loading} aria-busy={loading}>
            {loading ? "Creating…" : "Create group"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
