import { useEffect, useState } from "react";
import { AuthContext } from "./AuthContext";
import * as auth from "../services/auth";

export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [connection, setConnection] = useState(null);
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return;
    let active = true;
    let socket;
    const client = new URL("/socket.io/socket.io.esm.min.js", window.location.origin).href;
    // B1 serves the Socket.IO client that matches its protocol version.
    import(/* @vite-ignore */ client).then(({ io }) => {
      if (!active) return;
      socket = io({ withCredentials: true, autoConnect: false });
      setConnection({ userId, socket });
      socket.connect();
    }).catch(() => {
      // Friends and chat still support HTTP if the socket client is unavailable.
    });
    return () => {
      active = false;
      socket?.disconnect();
    };
  }, [userId]);

  useEffect(() => {
    const controller = new AbortController();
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

  async function signIn(email, password) {
    const data = await auth.login(email.trim().toLowerCase(), password);
    setUser(data.user);
    setError("");
  }
  async function signOut() {
    await auth.logout();
    setUser(null);
  }
  async function changePassword(fields) {
    await auth.changePassword(fields);
    setUser(null);
  }
  async function resetPassword(fields) {
    await auth.resetPassword(fields);
    setUser(null);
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
