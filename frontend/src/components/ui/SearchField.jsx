import { Search, X } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { limitSearch, maxSearchLength, maxSearchWords } from "../../utils/search";

export default function SearchField({ id, label, placeholder, value, onChange, maxLength = maxSearchLength, delay = 150 }) {
  const [draft, setDraft] = useState(value);
  const input = useRef(null);
  const [previous, setPrevious] = useState(value);
  const [composing, setComposing] = useState(false);
  if (value !== previous) {
    setPrevious(value);
    if (draft.trim() !== value) setDraft(value);
  }

  const commit = useEffectEvent(onChange);
  const query = draft.trim();
  useEffect(() => {
    if (composing || value === query) return;
    const timer = setTimeout(() => commit(query), query ? delay : 0);
    return () => clearTimeout(timer);
  }, [query, value, delay, composing]);

  const atLimit = draft.length >= maxLength || draft.trim().split(/\s+/u).length >= maxSearchWords;
  const hint = `Up to ${maxSearchWords} words and ${maxLength} characters.`;
  return (
    <div className="min-w-0">
      <label className="sr-only" htmlFor={id}>{label}</label>
      <div className="relative">
        <Search size={18} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
        <input
          ref={input}
          id={id}
          type="search"
          enterKeyHint="search"
          className="input filter-input min-h-11 ps-10 pe-10 [&::-webkit-search-cancel-button]:hidden"
          placeholder={placeholder}
          title={hint}
          aria-describedby={id + "-limit"}
          value={draft}
          onKeyDown={event => {
            if (event.key !== "Enter" || composing || event.nativeEvent.isComposing) return;
            event.preventDefault();
            if (!event.repeat && query !== value) onChange(query);
          }}
          onCompositionStart={() => setComposing(true)}
          onCompositionEnd={event => {
            setComposing(false);
            setDraft(limitSearch(event.currentTarget.value, maxLength));
          }}
          onChange={event => setDraft(event.nativeEvent.isComposing ? event.target.value : limitSearch(event.target.value, maxLength))}
        />
        {draft && (
          <button type="button" aria-label="Clear search" className="absolute end-1 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-lg text-muted hover:bg-soft hover:text-fg"
            onClick={() => {
              setDraft("");
              input.current?.focus();
            }}>
            <X size={17} aria-hidden="true" />
          </button>
        )}
      </div>
      <p id={id + "-limit"} className={atLimit ? "mt-1 text-xs text-muted" : "sr-only"}>{hint}</p>
    </div>
  );
}
