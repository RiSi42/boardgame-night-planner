import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { login } from "../api/authApi";
import type { AuthContextValue, AuthSession } from "../types/auth";

const AUTH_STORAGE_KEY = "bg_session";
const SESSION_DAYS = 7;

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function isSessionValid(session: AuthSession) {
  const expiresAt = new Date(session.expiresAt).getTime();
  return Number.isFinite(expiresAt) && expiresAt > Date.now();
}

function readStoredSession(): AuthSession | null {
  const raw = localStorage.getItem(AUTH_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as AuthSession;
    if (!parsed?.expiresAt) return null;
    if (!isSessionValid(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeStoredSession(session: AuthSession | null) {
  if (!session) {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    return;
  }
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const stored = readStoredSession();
    setSession(stored);
    setIsLoading(false);
  }, []);

  const signIn = async (username: string, password: string) => {
    const user = await login(username, password);

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + SESSION_DAYS);

    const nextSession: AuthSession = {
      userId: String(user.id),
      username: user.username,
      isAdmin: Boolean(user.is_admin),
      isActive: Boolean(user.is_active),
      expiresAt: expiresAt.toISOString(),
    };

    setSession(nextSession);
    writeStoredSession(nextSession);
  };

  const signOut = () => {
    setSession(null);
    writeStoredSession(null);
  };

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      isLoading,
      signIn,
      signOut,
    }),
    [session, isLoading]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth deve essere usato dentro AuthProvider");
  }
  return ctx;
}
