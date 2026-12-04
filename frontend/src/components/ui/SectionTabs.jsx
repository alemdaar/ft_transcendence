import { useEffect, useRef } from "react";

export default function SectionTabs({ id, label, tabs, value, onChange }) {
  const list = useRef(null);
  useEffect(() => {
    const container = list.current;
    const selected = container?.querySelector('[aria-selected="true"]');
    if (!selected) return;
    const outer = container.getBoundingClientRect();
    const inner = selected.getBoundingClientRect();
    if (inner.right > outer.right)
      container.scrollLeft += inner.right - outer.right + 8;
    else if (inner.left < outer.left)
      container.scrollLeft -= outer.left - inner.left + 8;
  }, [value, tabs]);
  function move(event, index) {
    let next;
    if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
    else if (event.key === "ArrowLeft")
      next = (index + tabs.length - 1) % tabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = tabs.length - 1;
    else return;
    event.preventDefault();
    onChange(tabs[next].value);
    const buttons = event.currentTarget.parentElement.querySelectorAll('[role="tab"]');
    buttons[next].focus();
  }

  return (
    <div
      ref={list}
      role="tablist"
      aria-label={label}
      className="flex gap-1 overflow-x-auto border-b border-line"
    >
      {tabs.map(
        ({ value: tab, label: text, icon: Icon, count, soon }, index) => (
          <button
            key={tab}
            type="button"
            role="tab"
            id={`${id}-${tab}-tab`}
            aria-controls={`${id}-${tab}-panel`}
            aria-selected={value === tab}
            tabIndex={value === tab ? 0 : -1}
            onKeyDown={(event) => move(event, index)}
            onClick={() => onChange(tab)}
            className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition-colors ${value === tab ? "border-highlight text-highlight" : "border-transparent text-muted hover:text-fg"}`}
          >
            {Icon && <Icon size={16} aria-hidden="true" />}
            {text}
            {count != null && (
              <span className="rounded-full bg-soft px-1.5 text-xs text-muted">
                {count}
              </span>
            )}
            {soon && (
              <span className="text-[10px] font-normal text-muted">Soon</span>
            )}
          </button>
        ),
      )}
    </div>
  );
}
