import { Crown, HandHelping, Trophy } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import UserIdentity from "../components/auth/UserIdentity";
import Button from "../components/ui/Button";
import useAuth from "../hooks/useAuth";
import useStudyProgress from "../hooks/useStudyProgress";
import { getLeaderboard } from "../services/leaderboard";
import { progressReads } from "../services/readCache";

const formatNumber = new Intl.NumberFormat();
const rankStyles = {
  1: { ring: "ring-amber-500/60", badge: "bg-amber-300 text-amber-950", tint: "[--selected:#fff0c4] [--highlight:#854d0e] dark:[--selected:#533d16] dark:[--highlight:#fde68a]" },
  2: { ring: "ring-slate-400/65", badge: "bg-slate-600 text-white", tint: "[--selected:#edf2f6] [--highlight:#334155] dark:[--selected:#293745] dark:[--highlight:#d5e4f2]" },
  3: { ring: "ring-orange-500/55", badge: "bg-orange-700 text-white", tint: "[--selected:#fff1e6] [--highlight:#9a3412] dark:[--selected:#4b2e22] dark:[--highlight:#fed7aa]" },
};
const winnerStyle = "border-amber-200 bg-amber-50 dark:border-amber-400/25 dark:bg-surface";

function helperName(helper) {
  return helper.username?.trim() || "Unknown user";
}

function HelperLink({ helper }) {
  const name = helperName(helper);
  return name === "Unknown user" ? name : (
    <Link to={"/profile/" + helper.id} className="rounded hover:text-highlight hover:underline">
      <bdi>{name}</bdi>
    </Link>
  );
}

function HelperAvatar({ helper, podium = false }) {
  const style = rankStyles[helper.rank];
  return (
    <div aria-hidden="true" className={"relative flex w-fit shrink-0 rounded-full " + (podium ? "p-1 ring-2 " + style.ring + " " + style.tint : "")}>
      <UserIdentity
        user={{ username: helperName(helper), avatarUrl: helper.avatarUrl }}
        initialsFallback
        compact
        avatarClassName={podium ? "size-9 sm:size-13" : "size-8 sm:size-9"}
      />
      {podium && (
        <span className={"absolute inset-x-0 -bottom-2 mx-auto grid size-5 place-items-center rounded-full text-[10px] font-bold " + style.badge}>
          {helper.rank}
        </span>
      )}
    </div>
  );
}

function HelperStats({ helper, className = "" }) {
  return (
    <p className={"flex flex-wrap items-baseline gap-x-1.5 text-[11px] text-muted sm:text-xs " + className}>
      <span>Level {helper.level}</span>
      <span>{formatNumber.format(helper.totalSessions)} {helper.totalSessions === 1 ? "session" : "sessions"}</span>
    </p>
  );
}

function Podium({ helpers }) {
  if (helpers.length === 1) {
    const helper = helpers[0];
    return (
      <div className={"flex items-center gap-3 rounded-2xl border p-3 sm:gap-5 sm:p-5 " + winnerStyle}>
        <HelperAvatar helper={helper} podium />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-[color:var(--warning)]">
            <Trophy size={15} aria-hidden="true" /> Top helper
          </p>
          <p className="font-bold wrap-anywhere"><HelperLink helper={helper} /></p>
          <HelperStats helper={helper} />
        </div>
        <p className="shrink-0 text-sm font-bold tabular-nums text-highlight sm:text-lg">{formatNumber.format(helper.totalXp)} XP</p>
      </div>
    );
  }

  return (
    <ol className={"grid items-end gap-2 sm:gap-4 " + (helpers.length === 2 ? "grid-cols-2" : "grid-cols-3")}>
      {helpers.map(helper => {
        const winner = helper.rank === 1;
        const order = helpers.length === 3 ? { 1: "order-2", 2: "order-1", 3: "order-3" }[helper.rank] : "";
        return (
          <li key={helper.id} className={"flex min-w-0 flex-col items-center gap-2 rounded-2xl border px-1.5 pb-4 pt-3 text-center sm:px-4 sm:pb-5 sm:pt-4 " + order + " " + (winner ? winnerStyle : "border-line bg-surface")}>
            {winner && <Crown size={19} aria-hidden="true" className="text-[color:var(--warning)]" />}
            <span className="sr-only">Rank {helper.rank}</span>
            <HelperAvatar helper={helper} podium />
            <p className="mt-2 w-full text-xs font-bold wrap-anywhere sm:text-sm"><HelperLink helper={helper} /></p>
            <p className="text-xs font-bold tabular-nums text-highlight sm:text-sm">{formatNumber.format(helper.totalXp)} XP</p>
            <HelperStats helper={helper} className="justify-center" />
          </li>
        );
      })}
    </ol>
  );
}

function CurrentRank({ user, rank }) {
  const { progress } = useStudyProgress(rank?.totalXp == null || rank?.level == null ? user.id : undefined);
  const xp = rank?.totalXp ?? progress?.totalXp;
  const level = rank?.level ?? progress?.currLvl.level;
  let message = "Help another student to earn XP.";
  if (xp === 0) message = "Complete a help session to earn your first rank.";
  if (xp > 0) message = rank ? "Find another student to help." : "You’re outside the displayed rankings.";

  return (
    <section aria-label="Your ranking" className="card flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-center gap-3">
        <UserIdentity user={user} compact initialsFallback />
        <div className="min-w-0 space-y-0.5">
          <p className="flex flex-wrap items-baseline gap-x-2 text-sm font-bold">
            <span>You{rank && " · Rank " + rank.rank}</span>
            {xp != null && <span className="text-highlight">{formatNumber.format(xp)} XP</span>}
            {level != null && <span className="text-xs font-medium text-muted">Level {level}</span>}
          </p>
          <p className="text-xs text-muted">{message}</p>
        </div>
      </div>
      <Link className="btn-primary min-h-11 shrink-0" to="/study-request">
        <HandHelping size={16} aria-hidden="true" /> Find a request
      </Link>
    </section>
  );
}

function Rankings({ helpers, userId }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface">
      <table className="w-full table-fixed text-start text-sm">
        <caption className="sr-only">Remaining helper rankings by XP</caption>
        <thead className="border-b border-line text-xs font-semibold text-muted">
          <tr>
            <th scope="col" className="w-10 px-1 py-3 text-center sm:w-16">Rank</th>
            <th scope="col" className="px-1.5 py-3 text-start">Helper</th>
            <th scope="col" className="hidden w-20 px-2 py-3 text-end sm:table-cell">Level</th>
            <th scope="col" className="hidden w-20 px-2 py-3 text-end sm:table-cell">Sessions</th>
            <th scope="col" className="w-19 px-2.5 py-3 text-end sm:w-28 sm:pe-5">Total XP</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {helpers.map(helper => {
            const isCurrent = String(helper.id) === String(userId);
            return (
              <tr key={helper.id} className={isCurrent ? "bg-selected" : undefined}>
                <td className="p-1.5 text-center text-xs tabular-nums text-muted">{helper.rank}</td>
                <th scope="row" className="px-1.5 py-3 text-start font-normal">
                  <div className="flex min-w-0 items-center gap-2 sm:gap-3">
                    <HelperAvatar helper={helper} />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold wrap-anywhere sm:text-sm">
                        <HelperLink helper={helper} />
                        {isCurrent && <span className="ms-1 font-normal text-muted">(You)</span>}
                      </p>
                      <HelperStats helper={helper} className="mt-0.5 sm:hidden" />
                    </div>
                  </div>
                </th>
                <td className="hidden px-2 py-3 text-end tabular-nums text-muted sm:table-cell">{helper.level}</td>
                <td className="hidden px-2 py-3 text-end tabular-nums text-muted sm:table-cell">{formatNumber.format(helper.totalSessions)}</td>
                <td className="px-2.5 py-3 text-end text-xs font-bold tabular-nums text-highlight sm:pe-5 sm:text-sm">{formatNumber.format(helper.totalXp)} XP</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function Leaderboard() {
  const { user } = useAuth();
  const { headerControls } = useOutletContext() ?? {};
  const [helpers, setHelpers] = useState(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    progressReads.read("leaderboard", controller.signal, getLeaderboard)
      .then(entries => {
        if (!controller.signal.aborted) setHelpers(entries);
      })
      .catch(error => {
        if (!controller.signal.aborted) setError(error.message || "Could not load the leaderboard.");
      });
    return () => controller.abort();
  }, [attempt]);

  function retry() {
    setError("");
    setAttempt(value => value + 1);
  }

  const top = helpers?.filter(helper => rankStyles[helper.rank]);
  const rest = helpers?.filter(helper => !rankStyles[helper.rank]);
  const currentRank = helpers?.find(helper => String(helper.id) === String(user.id));
  const currentUserOnPodium = currentRank && rankStyles[currentRank.rank];

  return (
    <div className="min-w-0 space-y-5 sm:space-y-6">
      <div className="flex min-h-12 items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-[36px]">Leaderboard</h1>
          <p className="mt-1 text-sm text-muted">XP earned by helping other students.</p>
        </div>
        {headerControls}
      </div>

      {error ? (
        <div className="space-y-3 rounded-xl border border-danger-line bg-danger-soft p-4">
          <p role="alert" className="text-sm text-danger">{error}</p>
          <Button variant="secondary" onClick={retry}>Try again</Button>
        </div>
      ) : helpers === null ? (
        <div role="status" className="h-44 rounded-2xl border border-line bg-surface motion-safe:animate-pulse">
          <span className="sr-only">Loading leaderboard…</span>
        </div>
      ) : (
        <>
          {top.length > 0 ? (
            <section aria-labelledby="top-helpers-title" className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h2 id="top-helpers-title" className="text-base font-bold">Top helpers</h2>
                <span className="rounded-lg bg-soft px-2.5 py-1 text-xs font-semibold text-muted">All time</span>
              </div>
              <Podium helpers={top} />
            </section>
          ) : helpers.length === 0 && (
            <div role="status" className="card grid justify-items-center gap-3 py-9 text-center">
              <span className="grid size-11 place-items-center rounded-xl bg-selected text-highlight">
                <Trophy size={23} aria-hidden="true" />
              </span>
              <h2 className="font-bold">No helpers ranked yet.</h2>
            </div>
          )}
          {!currentUserOnPodium && <CurrentRank key={user.id} user={user} rank={currentRank} />}
          {rest.length > 0 && <Rankings helpers={rest} userId={user.id} />}
        </>
      )}
    </div>
  );
}
