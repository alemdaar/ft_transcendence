import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import useRequestActivity from "../../hooks/useRequestActivity";
import RequestActivityList from "./RequestActivityList";
import EditRequestModal from "./EditRequestModal";
import DeleteRequestModal from "./DeleteRequestModal";
import Button from "../ui/Button";

export default function MyRequestActivity({ onChanged }) {
  const [params, setParams] = useSearchParams();
  const scope = params.get("scope") === "iclaimed" ? "iclaimed" : "mine";
  function setScope(value) {
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.set("tab", "activity");
      if (value === "iclaimed") next.set("scope", value);
      else next.delete("scope");
      return next;
    });
  }
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const { requests, loading, error, reload, removeRequest } = useRequestActivity(scope);
  function changed() {
    setEditing(null);
    setDeleting(null);
    reload();
    onChanged();
  }
  function deleted(id) {
    removeRequest(id);
    setDeleting(null);
    onChanged();
  }
  return (
    <section className="space-y-5" aria-label="My request activity">
      <div role="group" aria-label="Activity type" className="flex gap-2">
        <Button
          variant={scope === "mine" ? "primary" : "secondary"}
          onClick={() => setScope("mine")}
        >
          My Requests
        </Button>
        <Button
          variant={scope === "iclaimed" ? "primary" : "secondary"}
          onClick={() => setScope("iclaimed")}
        >
          Requests I Claimed
        </Button>
      </div>
      <RequestActivityList
        requests={requests}
        loading={loading}
        error={error}
        scope={scope}
        onRetry={reload}
        onEdit={setEditing}
        onDelete={setDeleting}
      />
      {editing && (
        <EditRequestModal
          key={editing.id}
          request={editing}
          onClose={() => setEditing(null)}
          onSaved={changed}
        />
      )}
      {deleting && (
        <DeleteRequestModal
          request={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={deleted}
        />
      )}
    </section>
  );
}
