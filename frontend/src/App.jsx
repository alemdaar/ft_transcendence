import StudySession from "./pages/StudySession";
import GroupDetails from "./pages/GroupDetails";
import useTheme from "./hooks/useTheme";
import { BrowserRouter, Link, Route, Routes } from "react-router-dom";
import { Moon, Sun } from "lucide-react";
import Layout from "./components/layout/Layout.jsx";
import PageTransition from "./components/layout/PageTransition.jsx";
import Home from "./pages/Home.jsx";
import Friends from "./pages/Friends.jsx";
import FriendConversation from "./pages/FriendConversation.jsx";
import Login from "./pages/Login.jsx";
import Register from "./pages/Register.jsx";
import VerifyEmail from "./pages/VerifyEmail.jsx";
import ForgotPassword from "./pages/ForgotPassword.jsx";
import ResetPassword from "./pages/ResetPassword.jsx";
import Groups from "./pages/Groups.jsx";
import StudyRequests from "./pages/StudyRequests.jsx";
import Profile from "./pages/Profile.jsx";
import UserProfile from "./pages/UserProfile.jsx";
import Leaderboard from "./pages/Leaderboard.jsx";
import RequireAuth from "./components/auth/RequireAuth.jsx";

export default function App() {
  const [darkMode, setDarkMode] = useTheme();
  const themeButton = (
    <button
      type="button"
      className="theme-toggle"
      onClick={() => setDarkMode((value) => !value)}
      aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
    >
      {darkMode ? <Sun size={20} /> : <Moon size={20} />}
    </button>
  );
  const authPage = (page) => (
    <>
      <div className="fixed right-4 top-4 z-50">{themeButton}</div>
      <PageTransition>{page}</PageTransition>
    </>
  );
  return (
    <div className={darkMode ? "dark" : ""}>
      <div className="min-h-screen bg-bg text-fg">
        {/* Keep URL filters current between rapid inputs. PageTransition handles the animation. */}
        <BrowserRouter useTransitions={false}>
          <Routes>
            <Route element={<Layout themeButton={themeButton} />}>
              <Route element={<RequireAuth />}>
                <Route index element={<Home />} />
                <Route path="profile" element={<Profile />} />
                <Route path="profile/:id" element={<UserProfile />} />
                <Route path="leaderboard" element={<Leaderboard />} />
                <Route path="friends" element={<Friends />} />
                <Route path="friends/:friendshipId/chat" element={<FriendConversation />} />
                <Route path="groups/:id" element={<GroupDetails />} />
                <Route path="groups" element={<Groups />} />
                <Route path="sessions/:id" element={<StudySession />} />
                <Route path="study-request" element={<StudyRequests />} />
              </Route>
            </Route>
            <Route path="login" element={authPage(<Login />)} />
            <Route path="register" element={authPage(<Register />)} />
            <Route path="verify-email" element={authPage(<VerifyEmail />)} />
            <Route path="forgot-password" element={authPage(<ForgotPassword />)} />
            <Route path="reset-password" element={authPage(<ResetPassword />)} />
            <Route path="*" element={authPage(
              <main className="grid min-h-screen place-items-center px-4">
                <section className="card w-full max-w-md space-y-4">
                  <h1 className="text-2xl font-bold">Page not found</h1>
                  <p className="text-sm text-muted">Check the link or go back to Home.</p>
                  <Link to="/" replace className="btn-primary">Go to Home</Link>
                </section>
              </main>
            )} />
          </Routes>
        </BrowserRouter>
      </div>
    </div>
  );
}
