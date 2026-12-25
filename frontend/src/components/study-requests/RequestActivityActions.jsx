import { Link } from "react-router-dom";
import Button from "../ui/Button";

export default function RequestActivityActions({
  request,
  scope,
  onEdit,
  onDelete,
}) {
  const proposalPending =
    request.mode === "insite" && request.status === "pending";
  return (
    <div className="mt-5 flex flex-wrap justify-end gap-2">
      {scope === "mine" && request.status === "open" && (
        <>
          <Button variant="ghost" onClick={() => onEdit(request)}>
            Edit
          </Button>
          <Button variant="danger" onClick={() => onDelete(request)}>
            Delete
          </Button>
        </>
      )}
      {request.session?.id && ["pending", "claimed"].includes(request.status) && (
        <Link className="btn-primary" to={"/sessions/" + request.session.id}>
          {proposalPending && scope === "mine"
            ? "Review proposal"
            : "Open session"}
        </Link>
      )}
    </div>
  );
}
