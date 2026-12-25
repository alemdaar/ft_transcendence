import { useEffect, useId, useRef, useState } from "react";
import { Ellipsis, FolderOpen, Megaphone, MessageSquare, X } from "lucide-react";

const features = [
  { label: "Announcements", icon: Megaphone },
  { label: "Chat", icon: MessageSquare },
  { label: "Resources", icon: FolderOpen },
];

function positionMenu(dialog, button) {
  const trigger = button.getBoundingClientRect();
  const gap = 8;
  const rtl = getComputedStyle(button).direction === "rtl";
  const left = rtl ? trigger.right - dialog.offsetWidth : trigger.left;
  const x = Math.max(gap, Math.min(left, window.innerWidth - dialog.offsetWidth - gap));
  const below = trigger.bottom + gap;
  const y = below + dialog.offsetHeight <= window.innerHeight - gap
    ? below
    : Math.max(gap, trigger.top - dialog.offsetHeight - gap);
  dialog.style.setProperty("--group-menu-x", x + "px");
  dialog.style.setProperty("--group-menu-y", y + "px");
}

export default function GroupMoreMenu() {
  const [open, setOpen] = useState(false);
  const trigger = useRef(null);
  const menu = useRef(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;

    function reposition() {
      if (menu.current?.open) positionMenu(menu.current, trigger.current);
    }
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, { passive: true });
    return () => {
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition);
    };
  }, [open]);

  function showMenu() {
    const dialog = menu.current;
    if (dialog.open) return;
    dialog.showModal();
    positionMenu(dialog, trigger.current);
    setOpen(true);
  }

  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={id}
        onClick={showMenu}
        className="inline-flex min-h-16 min-w-0 flex-col items-center justify-center gap-1.5 rounded-t-xl px-1.5 py-2 text-[13px] leading-tight font-medium text-muted hover:bg-soft hover:text-fg focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-highlight motion-safe:transition-colors md:min-h-[52px] md:w-36 md:flex-row md:justify-start md:gap-2 md:px-3 md:text-sm"
      >
        <Ellipsis size={21} className="shrink-0 md:size-[18px]" aria-hidden="true" />
        More
      </button>
      <dialog
        ref={menu}
        id={id}
        aria-labelledby={id + "-title"}
        className="group-more-dialog max-h-[calc(100dvh-1rem)] overflow-y-auto overscroll-contain rounded-t-2xl border border-line bg-surface p-0 text-fg backdrop:bg-black/35 md:rounded-xl md:shadow-lg md:backdrop:bg-transparent"
        onClose={() => {
          setOpen(false);
          trigger.current?.focus({ preventScroll: true });
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
      >
        <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:p-2">
          <div aria-hidden="true" className="mx-auto mb-2 h-1 w-9 rounded-full bg-line md:hidden" />
          <div className="flex items-center justify-between gap-3 ps-2">
            <h2 id={id + "-title"} className="text-sm font-semibold">More</h2>
            <button
              type="button"
              aria-label="Close More"
              className="grid size-11 place-items-center rounded-lg text-muted hover:bg-soft focus-visible:outline-2 focus-visible:outline-highlight md:size-8"
              onClick={() => menu.current.close()}
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          <ul className="mt-1">
            {features.map(({ label, icon: Icon }) => (
              <li key={label}>
                <button type="button" disabled className="flex min-h-12 w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-start text-sm text-muted">
                  <Icon size={18} className="shrink-0" aria-hidden="true" />
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{label}</span>
                  <span className="badge shrink-0 bg-soft text-muted">Soon</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </dialog>
    </>
  );
}
