import { useEffect, useRef } from "react";

export default function ChatThread({ label, latestId, className = "", children }) {
  const thread = useRef(null);

  useEffect(() => {
    if (latestId != null && thread.current) {
      thread.current.scrollTop = thread.current.scrollHeight;
    }
  }, [latestId]);

  return (
    <ol ref={thread} aria-label={label} dir="ltr" className={`min-h-0 space-y-4 overflow-y-auto py-2 ${className}`}>
      {children}
    </ol>
  );
}
