import { Link } from "react-router-dom";

const groupColors = [
  "bg-selected text-highlight",
  "bg-violet-100 text-violet-800 dark:bg-violet-500/20 dark:text-violet-200",
  "badge-online",
  "badge-campus",
];

export default function SidebarGroups({ groups, groupCount, loading, onNavigate }) {
  return (
    <section aria-label="My groups" className="mt-5 border-t border-line px-1 pt-4">
      <h2>
        <Link to="/groups?view=mine" onClick={onNavigate} className="mb-1.5 flex min-h-11 items-center justify-between gap-2 px-2 text-xs font-semibold tracking-wider text-muted uppercase hover:text-highlight">
          My groups
          {groupCount != null && <span className="rounded-full bg-soft px-1.5 tracking-normal">{groupCount}</span>}
        </Link>
      </h2>
      {groups?.length ? (
        <ul>
          {groups.map((group, index) => (
            <li key={group.id}>
              <Link to={`/groups/${group.id}`} onClick={onNavigate} className="flex min-h-11 min-w-0 items-center gap-2.5 rounded-xl px-2 py-1.5 text-sm font-semibold hover:bg-soft">
                <span aria-hidden="true" className={`grid size-8 shrink-0 place-items-center rounded-lg text-xs ${groupColors[index % groupColors.length]}`}>
                  {Array.from(group.name.trim())[0]?.toLocaleUpperCase() || "·"}
                </span>
                <span dir="auto" className="min-w-0 truncate">{group.name}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-2 text-xs text-muted">
          {loading ? "Loading groups…" : groups ? "No joined groups yet." : "Groups are unavailable."}
        </p>
      )}
    </section>
  );
}
