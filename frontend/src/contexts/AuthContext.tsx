import React, { createContext, useContext, useEffect, ReactNode } from "react";
import api, { UserMe } from "../api";
import { useSession } from "../hooks/useSession";
import { useLang } from "./LanguageContext";

interface AuthContextType {
  user: UserMe | null;
  token: string | null;
  /** A session exists but we don't know the user yet: don't treat them as logged out. */
  loading: boolean;
  /** Start a session; `user` follows once the server has confirmed it. */
  login: (token: string) => void;
  logout: () => void;
  /** After saving the profile, with what the server returned. */
  updateUser: (user: UserMe) => void;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { user, token, loading, start, end, setUser } =
    useSession<UserMe>("token", () => api.get<UserMe>("/auth/me").then((r) => r.data));
  const { setLang } = useLang();

  const preferred = user?.preferred_language;
  useEffect(() => {
    if (preferred === "en" || preferred === "es") setLang(preferred);
  }, [user?.id, preferred]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <AuthContext.Provider value={{ user, token, loading, login: start, logout: end, updateUser: setUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
