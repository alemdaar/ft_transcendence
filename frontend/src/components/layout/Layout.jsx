import HeaderAccount from "../auth/HeaderAccount";
import AccountMenu from "../auth/AccountMenu";
import SidebarGroups from "./SidebarGroups";
import PageTransition from "./PageTransition";
import useAuth from "../../hooks/useAuth";
import useHomeOverview from "../../hooks/useHomeOverview";
import useSidebarGroups from "../../hooks/useSidebarGroups";
import useStudyProgress from "../../hooks/useStudyProgress";
import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import {
  BookOpen,
  GraduationCap,
  Hand,
  Home,
  LogIn,
  Menu,
  Trophy,
  Users,
  X,
} from "lucide-react";

const navigation = [
  { path: "/", label: "Home", icon: Home },
  { path: "/study-request", label: "Study Requests", shortLabel: "Requests", icon: Hand },
  { path: "/groups", label: "Study Groups", shortLabel: "Groups", icon: BookOpen },
  { path: "/leaderboard", label: "Leaderboard", shortLabel: "Ranks", icon: Trophy },
  { path: "/friends", label: "Friends", icon: Users },
];

function SidebarLinks({ onNavigate }) {
  return navigation.map(({ path, label, icon: Icon }) => (
      <NavLink
        key={label}
        to={path}
        end={path === "/"}
        onClick={onNavigate}
        className={({ isActive }) =>
          `sidebar-link min-h-11 ${isActive ? "sidebar-link-active" : ""}`
        }
      >
        <Icon size={20} aria-hidden="true" />
        <span>{label}</span>
      </NavLink>
  ));
}

export default function Layout({ themeButton }) {
  const location = useLocation();
  const pathname = location.pathname.replace(/\/+$/, "") || "/";
  const isGroups = /^\/groups(?:\/|$)/.test(pathname);
  const isProfile = /^\/profile(?:\/|$)/.test(pathname);
  const isSession = pathname.startsWith("/sessions/");
  const isHome = pathname === "/";
  const isFriends = /^\/friends(?:\/|$)/.test(pathname);
  const isConversation = /^\/friends\/[^/]+\/chat$/.test(pathname);
  const isStudyRequests = pathname === "/study-request";
  const isLeaderboard = pathname === "/leaderboard";
  const isDashboard = isHome || isProfile || isSession || isLeaderboard || isFriends;
  const hasDashboardSidebar = isDashboard || isGroups || isStudyRequests;
  const isWideWorkspace = isGroups || isStudyRequests || isFriends || isLeaderboard;
  const { user } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const homeOverview = useHomeOverview(isHome ? user?.id : undefined);
  const sidebarGroups = useSidebarGroups(hasDashboardSidebar ? user?.id : undefined, pathname === "/groups", sidebarOpen);
  const showProgress = isHome || pathname === "/profile";
  const studyProgress = useStudyProgress(showProgress ? user?.id : undefined, pathname);
  const totalXp = studyProgress.progress?.totalXp;
  const menu = useRef(null);
  const title =
    navigation.find(
      (item) =>
        item.path === location.pathname ||
        (item.path === "/groups" && location.pathname.startsWith("/groups/")),
    )?.label ||
    (isSession ? "Session Hub" : "StudyPeer");

  useEffect(() => {
    if (sidebarOpen) menu.current?.showModal();
    else menu.current?.close();
  }, [sidebarOpen]);

  const brandLabel = hasDashboardSidebar ? <span>StudyPeer</span> : <span>Study<span className="text-highlight">Peer</span></span>;
  const brand = (
    <Link
      to="/"
      onClick={() => setSidebarOpen(false)}
      className="flex items-center gap-3 text-lg font-bold text-fg"
      aria-label="StudyPeer home"
    >
      <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${hasDashboardSidebar ? "text-highlight" : "bg-brand-600 text-white"}`}>
        <GraduationCap size={hasDashboardSidebar ? 31 : 20} aria-hidden="true" />
      </span>
      {brandLabel}
    </Link>
  );

  return (
    <div className={`min-h-screen bg-bg text-fg ${isGroups ? "groups-layout" : ""} ${isDashboard ? "dashboard-layout" : ""} ${hasDashboardSidebar ? "dashboard-theme" : ""}`}>
      <aside className={`fixed inset-y-0 start-0 z-30 hidden w-64 flex-col border-e border-line bg-surface lg:flex ${hasDashboardSidebar ? "home-dashboard-sidebar" : ""}`}>
        <div className={`flex shrink-0 items-center ${hasDashboardSidebar ? "h-22 px-5" : "h-16 border-b border-line px-6"}`}>
          {brand}
        </div>
        <nav
          aria-label="Main navigation"
          className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-4"
        >
          <SidebarLinks />
          {hasDashboardSidebar && user && <SidebarGroups {...sidebarGroups} />}
        </nav>
        <div className="mt-auto shrink-0 border-t border-line p-3">
          {user ? (
            hasDashboardSidebar ? <HeaderAccount inSidebar /> : <AccountMenu totalXp={totalXp} />
          ) : (
            <Link className="sidebar-link" to="/login">
              <LogIn size={18} />
              Sign in
            </Link>
          )}
        </div>
      </aside>
      <dialog
        ref={menu}
        onCancel={() => setSidebarOpen(false)}
        onClose={() => setSidebarOpen(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) setSidebarOpen(false);
        }}
        className={`mobile-sidebar ${hasDashboardSidebar ? "home-dashboard-sidebar home-dashboard-drawer" : ""}`}
        aria-label="Navigation menu"
      >
        <div className={`flex flex-col ${hasDashboardSidebar ? "h-dvh" : "min-h-dvh bg-surface"}`}>
          <div className="flex h-16 shrink-0 items-center justify-between border-b border-line px-4">
            {brand}
            <button
              type="button"
              className="theme-toggle"
              aria-label="Close navigation"
              onClick={() => setSidebarOpen(false)}
            >
              <X size={20} />
            </button>
          </div>
          <nav
            aria-label="Mobile navigation"
            className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-4"
          >
            <SidebarLinks onNavigate={() => setSidebarOpen(false)} />
            {hasDashboardSidebar && user && <SidebarGroups {...sidebarGroups} onNavigate={() => setSidebarOpen(false)} />}
          </nav>
          <div className="shrink-0 border-t border-line p-3">
            {user ? (
              hasDashboardSidebar ? <HeaderAccount inSidebar onNavigate={() => setSidebarOpen(false)} /> : <AccountMenu totalXp={totalXp} onSignedOut={() => setSidebarOpen(false)} />
            ) : (
              <Link
                to="/login"
                className="sidebar-link"
                onClick={() => setSidebarOpen(false)}
              >
                <LogIn size={18} />
                Sign in
              </Link>
            )}
          </div>
        </div>
      </dialog>
      <div className="min-w-0 lg:ps-64">
        <header className={`sticky top-0 z-20 flex h-16 items-center justify-between border-b border-line px-4 lg:px-8 ${hasDashboardSidebar ? "bg-surface lg:hidden" : "bg-surface/90 backdrop-blur-md"}`}>
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
              aria-expanded={sidebarOpen}
              className={hasDashboardSidebar ? "flex min-h-11 items-center gap-2 rounded-lg text-base font-bold" : "theme-toggle lg:hidden"}
            >
              <Menu size={21} aria-hidden="true" />
              {hasDashboardSidebar && brandLabel}
            </button>
            {!hasDashboardSidebar && <h1 className="truncate text-lg font-bold">{title}</h1>}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {themeButton}
            {!hasDashboardSidebar && <HeaderAccount />}
          </div>
        </header>
        <main className={`app-content mx-auto min-w-0 px-4 sm:px-6 lg:px-8 ${isConversation ? "" : "py-6 pb-24 lg:py-8"} ${isWideWorkspace ? "max-w-[96rem]" : isHome ? "max-w-[94rem]" : "max-w-6xl"}`}>
          <PageTransition>
            <Outlet context={{
              studyProgress,
              homeOverview,
              refreshSidebarGroups: sidebarGroups.refresh,
              headerControls: hasDashboardSidebar ? (
                <div className="hidden shrink-0 items-center gap-2 lg:flex">
                  {themeButton}
                </div>
              ) : null,
            }} />
          </PageTransition>
        </main>
      </div>
      <nav
        id="quick-navigation"
        aria-label="Quick navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-surface py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:hidden"
      >
        {navigation
          .map(({ path, label, shortLabel, icon: Icon }) => (
            <NavLink
              key={path}
              to={path}
              aria-label={label}
              end={path === "/"}
              className={({ isActive }) =>
                `relative flex min-h-11 min-w-0 flex-col items-center gap-1 rounded-lg px-0.5 py-1 text-center text-[10px] min-[360px]:text-[11px] min-[400px]:text-xs ${isActive ? "font-semibold text-highlight before:absolute before:inset-x-1/3 before:-top-2 before:h-0.5 before:rounded-full before:bg-highlight" : "text-muted"}`
              }
            >
              <Icon size={20} aria-hidden="true" />
              <span>{shortLabel ?? label}</span>
            </NavLink>
          ))}
      </nav>
    </div>
  );
}
