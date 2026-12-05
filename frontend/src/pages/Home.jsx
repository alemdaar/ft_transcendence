import { Link } from "react-router-dom";
import { ArrowRight, BookOpen, Hand, MapPin, Zap } from "lucide-react";
import useAuth from "../hooks/useAuth";
import HomeOverview from "../components/layout/HomeOverview";

export default function Home() {
  const { user } = useAuth();
  const name = user?.username || user?.displayname || "Student";
  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-brand-700 p-6 text-white sm:p-8">
        <p className="mb-2 text-sm text-brand-100">
          {user ? "Welcome back," : "Learn better together"}
        </p>
        <h2 className="text-2xl font-bold tracking-tight">
          {user ? name : "Welcome to StudyPeer"}
        </h2>
        <p className="mt-2 text-sm text-brand-100">
          Learn together, share knowledge, and grow with your peers.
        </p>
        {user && (
          <div className="mt-5 flex flex-wrap items-center gap-5 border-t border-white/15 pt-5 text-sm">
            <span className="flex items-center gap-2">
              <Zap size={17} />
              {user.points ?? 0} points
            </span>
            {user.campus && (
              <span className="flex items-center gap-2">
                <MapPin size={17} />
                {user.campus}
              </span>
            )}
          </div>
        )}
      </div>
      {user && <HomeOverview key={user.id} userId={user.id} />}
      <div>
        <h3 className="text-lg font-semibold">What would you like to do?</h3>
        <p className="mt-1 text-sm text-muted">
          Connect with your peers through a request or a study group.
        </p>
      </div>
      <section
        className="grid gap-4 sm:grid-cols-2"
        aria-label="Explore StudyPeer"
      >
        {[
          {
            to: "/study-request",
            title: "Study Requests",
            description: "Ask for help or share what you know.",
            icon: Hand,
          },
          {
            to: "/groups",
            title: "Study Groups",
            description: "Find your community and learn together.",
            icon: BookOpen,
          },
        ].map(({ to, title, description, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            className="card block transition hover:border-highlight"
          >
            <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-selected text-highlight">
              <Icon size={22} />
            </span>
            <h3 className="font-bold">{title}</h3>
            <p className="mt-2 text-sm text-muted">{description}</p>
            <span className="mt-5 flex items-center gap-2 text-sm font-semibold text-highlight">
              Explore <ArrowRight size={16} />
            </span>
          </Link>
        ))}
      </section>
      {!user && (
        <p className="text-center text-sm text-muted">
          <Link
            to="/login"
            className="font-semibold text-highlight hover:underline"
          >
            Sign in
          </Link>{" "}
          to see your requests, sessions, and groups.
        </p>
      )}
    </div>
  );
}
