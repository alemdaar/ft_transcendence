import { useEffect, useId, useRef, useState } from "react";

export default function CardDescription({ children, className = "", expandable = true }) {
  const id = useId();
  const preview = useRef(null);
  const [expanded, setExpanded] = useState(false);
  const [canExpand, setCanExpand] = useState(false);

  useEffect(() => {
    if (!expandable || expanded || !preview.current) return;
    const element = preview.current;
    const observer = new ResizeObserver(() => {
      setCanExpand(element.scrollHeight > element.clientHeight + 1);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [children, expandable, expanded]);

  return (
    <div className={`${expandable ? "min-h-17" : "min-h-12"} ${className}`}>
      {children && (
        <p id={id} ref={preview} dir="auto" className={`min-h-12 whitespace-pre-wrap text-sm leading-6 text-muted [overflow-wrap:anywhere] ${expandable && expanded ? "" : "line-clamp-2"}`}>
          {children}
        </p>
      )}
      {children && expandable && canExpand && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={id}
          className="relative z-1 mt-1 block cursor-pointer rounded text-xs font-semibold italic text-highlight hover:underline focus-visible:outline-2 focus-visible:outline-highlight"
          onClick={() => setExpanded(value => !value)}
        >
          {expanded ? "Show less" : "Show more"}
        </button>
      )}
    </div>
  );
}
