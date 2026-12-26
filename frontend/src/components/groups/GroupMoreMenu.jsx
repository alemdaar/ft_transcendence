import { useEffect, useId, useRef, useState } from "react";
import { Ellipsis, FolderOpen, Megaphone, MessageSquare, X } from "lucide-react";

const features = [
  { label: "Announcements", icon: Megaphone },
  { label: "Chat", icon: MessageSquare },
  { label: "Resources", icon: FolderOpen },
];

export function GroupUpcomingTabs() {
  return (
    <div className="flex flex-wrap">
      {features.map(({ label, icon: Icon }) => (
        <button key={label} type="button" disabled className="inline-flex min-h-[52px] items-center gap-1 px-2 text-[13px] text-muted opacity-65 xl:gap-2 xl:px-3 xl:text-sm">
          <Icon size={16} className="xl:size-[18px]" aria-hidden="true" />
          {label}
          <span className="text-[10px]">Soon</span>
        </button>
      ))}
    </div>
  );
}

export default function GroupMoreMenu() {
  const [open, setOpen] = useState(false);
  const trigger = useRef(null);
  const menu = useRef(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;

    const desktop = window.matchMedia("(min-width: 48rem)");
    function closeOnDesktop() {
      if (desktop.matches) menu.current?.close();
    }
    closeOnDesktop();
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, [open]);

  function showMenu() {
    const dialog = menu.current;
    if (dialog.open) return;
    dialog.showModal();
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
        className="inline-flex min-h-16 min-w-0 flex-col items-center justify-center gap-1.5 rounded-t-xl px-1.5 py-2 text-[13px] leading-tight font-medium text-muted hover:bg-soft hover:text-fg focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-highlight motion-safe:transition-colors md:hidden"
      >
        <Ellipsis size={21} className="shrink-0" aria-hidden="true" />
        More
      </button>
      <dialog
        ref={menu}
        id={id}
        aria-labelledby={id + "-title"}
        className="group-more-dialog max-h-[calc(100dvh-1rem)] overflow-y-auto overscroll-contain rounded-t-2xl border border-line bg-surface p-0 text-fg backdrop:bg-black/35 md:hidden"
        onClose={() => {
          setOpen(false);
          trigger.current?.focus({ preventScroll: true });
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
      >
        <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div aria-hidden="true" className="mx-auto mb-2 h-1 w-9 rounded-full bg-line" />
          <div className="flex items-center justify-between gap-3 ps-2">
            <h2 id={id + "-title"} className="text-sm font-semibold">More</h2>
            <button
              type="button"
              aria-label="Close More"
              className="grid size-11 place-items-center rounded-lg text-muted hover:bg-soft focus-visible:outline-2 focus-visible:outline-highlight"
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
