import { Fragment, useEffect, useRef } from "react";

const layouts = {
  default: "flex gap-1 overflow-x-auto border-b border-line",
  navigation: "relative grid grid-cols-[repeat(var(--tab-count),minmax(0,1fr))] border-b border-line [--tab-width:9rem] md:grid-cols-[repeat(var(--tab-count),var(--tab-width))]",
  segmented: "relative grid max-w-full grid-cols-2 rounded-xl bg-soft p-1 sm:w-70",
};

const tabLayouts = {
  default: "shrink-0 gap-2 border-b-2 px-4 py-3 text-sm font-semibold",
  navigation: "relative z-10 min-h-16 min-w-0 flex-col justify-center gap-1.5 rounded-t-xl px-1.5 py-2 text-center text-[13px] leading-tight md:min-h-[52px] md:flex-row md:justify-start md:gap-2 md:px-3 md:text-start md:text-sm",
  segmented: "relative z-10 min-h-11 justify-center rounded-[0.625rem] px-2 py-2 text-sm",
};

export default function SectionTabs({ id, label, tabs, value, onChange, variant = "default", className = "", desktopAfterFirst }) {
  const list = useRef(null);
  const selectedIndex = tabs.findIndex(tab => tab.value === value);
  const navigation = variant === "navigation";
  const segmented = variant === "segmented";
  const hasDesktopInsert = navigation && Boolean(desktopAfterFirst);
  const underlineOffset = hasDesktopInsert ? {
    "--mobile-tab-start": `${100 * selectedIndex / tabs.length}%`,
    "--desktop-tab-start": selectedIndex === 0 ? "0px" : `calc(100% - ${tabs.length - selectedIndex} * var(--tab-width))`,
  } : { transform: `translateX(calc(${selectedIndex * 100}% * var(--tab-direction)))` };
  useEffect(() => {
    if (variant !== "default") return;
    const container = list.current;
    const selected = container?.querySelector('[aria-selected="true"]');
    if (!selected) return;
    const outer = container.getBoundingClientRect();
    const inner = selected.getBoundingClientRect();
    if (inner.right > outer.right)
      container.scrollLeft += inner.right - outer.right + 8;
    else if (inner.left < outer.left)
      container.scrollLeft -= outer.left - inner.left + 8;
  }, [value, tabs, variant]);
  function move(event, index) {
    const enabled = tabs.map((tab, position) => tab.disabled ? -1 : position).filter(position => position >= 0);
    const current = enabled.indexOf(index);
    let next;
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      const direction = getComputedStyle(event.currentTarget).direction === "rtl" ? -1 : 1;
      const step = event.key === "ArrowRight" ? direction : -direction;
      next = enabled[(current + step + enabled.length) % enabled.length];
    }
    else if (event.key === "Home") next = enabled[0];
    else if (event.key === "End") next = enabled.at(-1);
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
      className={`${layouts[variant]} [--tab-direction:1] rtl:[--tab-direction:-1] ${hasDesktopInsert ? "md:flex md:w-fit md:max-w-full" : ""} ${className}`}
      style={navigation ? { "--tab-count": tabs.length } : undefined}
    >
      {(navigation || segmented) && selectedIndex >= 0 && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute motion-safe:duration-200 motion-safe:ease-out ${hasDesktopInsert
            ? "start-[var(--mobile-tab-start)] motion-safe:transition-[inset-inline-start] md:start-[var(--desktop-tab-start)]"
            : "motion-safe:transition-transform"} ${navigation
            ? `bottom-0 h-[3px] w-[calc(100%/var(--tab-count))] px-3 md:w-[var(--tab-width)] ${hasDesktopInsert ? "" : "start-0"}`
            : "inset-y-1 start-1 w-[calc(50%-0.25rem)] rounded-[0.625rem] bg-surface shadow-sm"}`}
          style={underlineOffset}
        >
          {navigation && <span className="block h-full rounded-full bg-highlight" />}
        </span>
      )}
      {tabs.map(
        ({ value: tab, label: text, mobileLabel, icon: Icon, count, countLabel = "incoming requests", soon, disabled }, index) => (
          <Fragment key={tab}>
            <button
              type="button"
              role="tab"
              id={`${id}-${tab}-tab`}
              aria-label={mobileLabel || count > 0 ? text : undefined}
              aria-controls={disabled ? undefined : `${id}-${tab}-panel`}
              aria-describedby={count > 0 ? `${id}-${tab}-count` : undefined}
              aria-selected={value === tab}
              tabIndex={value === tab ? 0 : -1}
              disabled={disabled}
              onKeyDown={(event) => move(event, index)}
              onClick={() => onChange(tab)}
              className={`inline-flex items-center motion-safe:transition-colors motion-safe:duration-200 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-highlight disabled:opacity-65 ${tabLayouts[variant]} ${hasDesktopInsert ? "md:w-[var(--tab-width)] md:shrink-0" : ""} ${value === tab
                ? `font-semibold text-highlight ${variant === "default" ? "border-highlight" : ""}`
                : `text-muted enabled:hover:text-fg ${variant === "default" ? "border-transparent" : "font-medium enabled:hover:bg-soft"}`}`}
            >
              {Icon && (
                <span className="relative shrink-0">
                  <Icon size={16} aria-hidden="true" className={navigation ? "size-[21px] md:size-[18px]" : undefined} />
                  {count > 0 && (
                    <span aria-hidden="true" className="absolute -top-1.5 -end-3 rounded-full bg-selected px-1 text-[10px] leading-4 font-semibold text-highlight md:hidden">
                      {count > 99 ? "99+" : count}
                    </span>
                  )}
                </span>
              )}
              {mobileLabel ? (
                <>
                  <span className="md:hidden">{mobileLabel}</span>
                  <span className="hidden md:inline">{text}</span>
                </>
              ) : <span>{text}</span>}
              {count > 0 && (
                <span aria-hidden="true" className="hidden rounded-full bg-selected px-1.5 text-[10px] leading-4 font-semibold text-highlight md:inline">
                  {count > 99 ? "99+" : count}
                </span>
              )}
              {count > 0 && <span id={`${id}-${tab}-count`} className="sr-only">{count} {countLabel}</span>}
              {soon && (
                <span className="text-[10px] font-normal text-muted">Soon</span>
              )}
            </button>
            {hasDesktopInsert && index === 0 && <div className="hidden min-w-0 md:block">{desktopAfterFirst}</div>}
          </Fragment>
        ),
      )}
    </div>
  );
}
