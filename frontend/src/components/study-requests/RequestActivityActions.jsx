import ActionMenu from "../ui/ActionMenu";
import { Link, useLocation } from "react-router-dom";
import { MessagesSquare, Pencil, Trash2 } from "lucide-react";
import Button from "../ui/Button";

export function RequestManagementMenu({ request, name, onEdit, onDelete }) {
  return (
    <ActionMenu
      label={`Actions for ${request.topic}`}
      name={name}
      width="w-36"
      iconSize={19}
      triggerClass="grid size-10 place-items-center rounded-lg text-muted hover:bg-soft focus-visible:outline-2 focus-visible:outline-highlight"
    >
      <Button variant="ghost" className="w-full justify-start" onClick={() => onEdit(request)}>
        <Pencil size={15} aria-hidden="true" /> Edit
      </Button>
      <Button variant="ghost" className="w-full justify-start text-danger" onClick={() => onDelete(request)}>
        <Trash2 size={15} aria-hidden="true" /> Delete
      </Button>
    </ActionMenu>
  );
}

export default function RequestActivityActions({ request, scope }) {
  const { search } = useLocation();
  const review = request.mode === "insite" && request.status === "pending" && scope === "mine";
  return (
    <div className="flex justify-end">
      <Link
        className="btn-primary min-h-10 px-3 py-2"
        to={"/sessions/" + request.session.id}
        state={{ studyRequestsSearch: search }}
      >
        <MessagesSquare size={16} aria-hidden="true" />
        {review ? "Review proposal" : "Open session"}
      </Link>
    </div>
  );
}
