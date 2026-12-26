import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Ellipsis, MessagesSquare, Pencil, Trash2 } from "lucide-react";
import Button from "../ui/Button";

export function RequestManagementMenu({ request, name, onEdit, onDelete }) {
  const menu = useRef(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    function closeOutside(event) {
      const details = menu.current;
      if (details && !details.contains(event.target)) details.open = false;
    }
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open]);

  function closeMenu() {
    menu.current.open = false;
    menu.current.querySelector("summary").focus();
  }

  return (
    <details
      ref={menu}
      name={name}
      className="relative"
      onToggle={event => setOpen(event.currentTarget.open)}
      onKeyDown={event => {
        if (event.key === "Escape" && menu.current.open) closeMenu();
      }}
      onBlur={event => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
          event.currentTarget.open = false;
        }
      }}
    >
      <summary aria-label={`Actions for ${request.topic}`} className="grid size-10 cursor-pointer list-none place-items-center rounded-lg text-muted hover:bg-soft focus-visible:outline-2 focus-visible:outline-highlight [&::-webkit-details-marker]:hidden">
        <Ellipsis size={19} aria-hidden="true" />
      </summary>
      <div className="absolute end-0 top-full z-10 mt-1 w-36 rounded-xl border border-line bg-surface p-1 shadow-lg">
        <Button variant="ghost" className="w-full justify-start" onClick={() => { closeMenu(); onEdit(request); }}>
          <Pencil size={15} aria-hidden="true" /> Edit
        </Button>
        <Button variant="ghost" className="w-full justify-start text-danger" onClick={() => { closeMenu(); onDelete(request); }}>
          <Trash2 size={15} aria-hidden="true" /> Delete
        </Button>
      </div>
    </details>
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
