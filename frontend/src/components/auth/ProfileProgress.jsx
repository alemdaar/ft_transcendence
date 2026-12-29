import { Award, Hexagon } from "lucide-react";
import Button from "../ui/Button";

const formatXp = new Intl.NumberFormat("en");
const formatDate = new Intl.DateTimeFormat("en", { dateStyle: "medium" });

function BadgeRow({ badge, dashboard = false }) {
  const earned = new Date(badge.earned_at);
  const hasDate = badge.earned_at && !Number.isNaN(earned.getTime());
  return (
    <li className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
      <span className={`grid shrink-0 place-items-center rounded-xl bg-[var(--warning-soft)] text-[color:var(--warning)] ${dashboard ? "size-12" : "size-8"}`}>
        <Award size={dashboard ? 27 : 17} aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className={`wrap-anywhere ${dashboard ? "font-bold" : "text-sm font-medium"}`}>{badge.badge}</p>
        {dashboard && <p className="mt-0.5 text-sm text-muted">Badge earned</p>}
      </div>
      {!dashboard && hasDate && (
        <time dateTime={badge.earned_at} className="shrink-0 text-xs text-muted">{formatDate.format(earned)}</time>
      )}
    </li>
  );
}

function ProgressDetails({ progress, dashboard }) {
  const { totalXp, currLvl, nextLevel, remainingXp, pourcentage, badges } = progress;
  const threshold = nextLevel?.minXP;
  const sortedBadges = dashboard ? [...badges].sort((first, second) =>
    (Date.parse(second.earned_at) || 0) - (Date.parse(first.earned_at) || 0) || Number(second.id) - Number(first.id)
  ) : badges;

  return (
    <>
      <div className="space-y-3">
        {dashboard ? (
          <div className="flex items-center gap-4 py-2">
            <span className="relative grid size-16 shrink-0 place-items-center text-2xl font-bold text-highlight" aria-hidden="true">
              <Hexagon size={64} strokeWidth={1.8} className="absolute inset-0 fill-selected" />
              <span className="relative">{currLvl.level}</span>
            </span>
            <div className="min-w-0">
              <p className="text-xl font-bold tracking-tight wrap-anywhere">{currLvl.name}</p>
              <p className="mt-1 text-sm text-muted">Level {currLvl.level}</p>
            </div>
          </div>
        ) : <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0 space-y-1.5">
            <span className="badge badge-open font-semibold">Level {currLvl.level}</span>
            <p className="text-lg font-bold tracking-tight wrap-break-word">{currLvl.name}</p>
          </div>
          <p className="text-xl font-bold tabular-nums text-highlight">{formatXp.format(totalXp)} XP</p>
        </div>}
        <div className={dashboard ? "space-y-2.5 pt-2" : "space-y-2 rounded-xl bg-bg px-3 py-3.5 sm:px-4"}>
          <div className="flex items-center justify-between gap-3 text-xs font-semibold text-muted">
            {dashboard ? (
              <span className="text-sm font-bold tabular-nums text-fg">
                {formatXp.format(totalXp)}{Number.isFinite(threshold) && ` / ${formatXp.format(threshold)}`} XP
              </span>
            ) : <span>Level progress</span>}
            <span className="tabular-nums text-highlight">{pourcentage}%</span>
          </div>
          <progress
            aria-label="Level progress"
            value={pourcentage}
            max={100}
            className={dashboard ? "sr-only" : "block h-2.5 w-full appearance-none overflow-hidden rounded-full bg-soft [&::-webkit-progress-bar]:bg-soft [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-primary [&::-moz-progress-bar]:rounded-full [&::-moz-progress-bar]:bg-primary"}
          />
          {dashboard && (
            <div aria-hidden="true" className="h-3 overflow-hidden rounded-full bg-soft">
              <div style={{ width: `${pourcentage}%` }} className="h-full origin-left rounded-full bg-primary motion-safe:animate-progress-fill rtl:origin-right" />
            </div>
          )}
          <p className="text-sm text-muted">
            {nextLevel
              ? <><strong className="font-semibold text-fg">{formatXp.format(remainingXp)} XP</strong> to Level {nextLevel.level}{!dashboard && ` (${nextLevel.name})`}</>
              : "Maximum level reached"}
          </p>
        </div>
      </div>

      <div className="space-y-2.5 border-t border-line pt-4">
        <h3 className={dashboard ? "sr-only" : "text-sm font-semibold"}>Earned badges</h3>
        {badges.length === 0 ? (
          <p className="text-sm text-muted">No badges earned yet.</p>
        ) : (
          <>
            <ul className="divide-y divide-line">
              {(dashboard ? sortedBadges.slice(0, 1) : sortedBadges).map(badge => <BadgeRow key={badge.id} badge={badge} dashboard={dashboard} />)}
            </ul>
            {dashboard && sortedBadges.length > 1 && (
              <details>
                <summary className="min-h-11 cursor-pointer content-center rounded-lg text-xs font-semibold text-highlight">Earlier badges</summary>
                <ul className="divide-y divide-line pt-2">
                  {sortedBadges.slice(1).map(badge => <BadgeRow key={badge.id} badge={badge} />)}
                </ul>
              </details>
            )}
          </>
        )}
      </div>
    </>
  );
}

export default function ProfileProgress({ progress, error, retry, dashboard = false }) {
  return (
    <section className={`card space-y-4 ${dashboard ? "p-4 shadow-none lg:p-6" : ""}`} aria-labelledby="profile-progress-title">
      <h2 id="profile-progress-title" className={dashboard ? "flex min-h-11 items-center text-xl font-bold tracking-tight sm:text-2xl" : "text-lg font-bold"}>Study progress</h2>
      {error ? (
        <div className="space-y-3">
          <p role="alert" className="text-sm text-danger">{error}</p>
          <Button variant="secondary" onClick={retry}>Try again</Button>
        </div>
      ) : progress ? (
        <ProgressDetails progress={progress} dashboard={dashboard} />
      ) : (
        <div role="status" className="space-y-3">
          <p className="text-sm text-muted">Loading study progress…</p>
          {dashboard && <div className="h-16 rounded-xl bg-soft motion-safe:animate-pulse" />}
        </div>
      )}
    </section>
  );
}
