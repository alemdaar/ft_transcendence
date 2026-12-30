import { useEffect, useRef, useState } from "react";
import { AuthContext } from "./AuthContext";
import * as auth from "../services/auth";
import { watchFriendChanges } from "../services/friends";

export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [connection, setConnection] = useState(null);
  const pendingSession = useRef(null);
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return;
    let active = true;
    let socket;
    let stopWatchingFriends;
    const client = new URL("/socket.io/socket.io.esm.min.js", window.location.origin).href;
    // B1 serves the Socket.IO client that matches its protocol version.
    import(/* @vite-ignore */ client).then(({ io }) => {
      if (!active) return;
      socket = io({ withCredentials: true, autoConnect: false });
      stopWatchingFriends = watchFriendChanges(socket);
      setConnection({ userId, socket });
      socket.connect();
    }).catch(() => {
      // Friends and chat still support HTTP if the socket client is unavailable.
    });
    return () => {
      active = false;
      stopWatchingFriends?.();
      socket?.disconnect();
    };
  }, [userId]);

  useEffect(() => {
    const controller = new AbortController();
    pendingSession.current = controller;
    async function loadSession() {
      setLoading(true);
      setError("");
      try {
        const user = await auth.getCurrentUser(controller.signal);
        if (!controller.signal.aborted) setUser(user);
      } catch (error) {
        if (!controller.signal.aborted) setError(error.message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    loadSession();
    return () => controller.abort();
  }, [revision]);

  function replaceSession(nextUser) {
    pendingSession.current?.abort();
    setLoading(false);
    setError("");
    setUser(nextUser);
  }
  async function signIn(email, password) {
    const data = await auth.login(email.trim().toLowerCase(), password);
    if (!data.user?.id) throw new Error("The server returned an invalid user profile.");
    replaceSession(data.user);
  }
  async function signOut() {
    await auth.logout();
    replaceSession(null);
  }
  async function changePassword(fields) {
    await auth.changePassword(fields);
    replaceSession(null);
  }
  async function resetPassword(fields) {
    await auth.resetPassword(fields);
    replaceSession(null);
  }
  function retry() {
    setRevision((value) => value + 1);
  }

  function updateUser(updated) {
    setUser((current) =>
      current && String(current.id) === String(updated.id)
        ? { ...current, ...updated }
        : current,
    );
  }

  return (
    <AuthContext.Provider
      value={{ user, loading, error, signIn, signOut, changePassword, resetPassword, retry, updateUser, socket: connection?.userId === userId ? connection?.socket : null }}
    >
      {children}
    </AuthContext.Provider>
  );
}
