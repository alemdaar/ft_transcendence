import { useLayoutEffect, useRef, useState } from "react";
import { Ellipsis } from "lucide-react";

export default function ActionMenu({ label, name, triggerClass, iconSize = 18, width = "w-44", children }) {
  const details = useRef(null);
  const panel = useRef(null);
  const [open, setOpen] = useState(false);

  useLayoutEffect(() => {
    if (!open) return;
    const root = details.current;
    const menu = panel.current;
    const nav = document.getElementById("quick-navigation");
    function position() {
      const trigger = root.getBoundingClientRect();
      const bottom = nav?.getClientRects().length ? nav.getBoundingClientRect().top : document.documentElement.clientHeight;
      const below = bottom - trigger.bottom - 16;
      const above = trigger.top - 16;
      const openAbove = menu.scrollHeight + 2 > below && above > below;
      menu.dataset.placement = openAbove ? "above" : "below";
      menu.style.maxHeight = Math.max(0, openAbove ? above : below) + "px";
    }
    function closeOutside(event) {
      if (!root.contains(event.target)) root.open = false;
    }
    position();
    document.addEventListener("pointerdown", closeOutside);
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, { passive: true });
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position);
    };
  }, [open]);

  function close() {
    details.current.open = false;
    details.current.querySelector("summary").focus({ preventScroll: true });
  }

  return (
    <details
      name={name}
      ref={details}
      className="relative"
      onToggle={event => setOpen(event.currentTarget.open)}
      onKeyDown={event => {
        if (event.key === "Escape" && event.currentTarget.open) close();
      }}
      onBlur={event => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
      }}
    >
      <summary aria-label={label} className={`cursor-pointer list-none [&::-webkit-details-marker]:hidden ${triggerClass}`}>
        <Ellipsis size={iconSize} aria-hidden="true" />
      </summary>
      <div
        ref={panel}
        onClick={event => { if (event.target.closest("button")) close(); }}
        className={`absolute end-0 top-full z-40 mt-2 overflow-y-auto overscroll-contain rounded-xl border border-line bg-surface p-1 shadow-lg data-[placement=above]:top-auto data-[placement=above]:bottom-full data-[placement=above]:mt-0 data-[placement=above]:mb-2 ${width}`}
      >
        {children}
      </div>
    </details>
  );
}
