import React, { createContext, useContext, useState, ReactNode } from "react";
import adminApi from "../adminApi";
import { useSession } from "../hooks/useSession";

interface AdminUser {
  id: number;
  username: string;
  totp_enabled: boolean;
}

interface AdminAuthContextValue {
  admin: AdminUser | null;
  totpRequired: boolean;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  verifyTotp: (code: string) => Promise<void>;
  logout: () => void;
}

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const { user: admin, loading, start, end } =
    useSession<AdminUser>("admin_token", () => adminApi.get<AdminUser>("/admin/auth/me").then((r) => r.data));
  const [preAuthToken, setPreAuthToken] = useState<string | null>(null);

  async function login(username: string, password: string) {
    const { data } = await adminApi.post("/admin/auth/token", new URLSearchParams({ username, password }));
    if (data.totp_required) setPreAuthToken(data.access_token);
    else start(data.access_token);
  }

  async function verifyTotp(code: string) {
    const { data } = await adminApi.post("/admin/auth/totp/verify", { code },
      { headers: { Authorization: `Bearer ${preAuthToken}` } });
    setPreAuthToken(null);
    start(data.access_token);
  }

  function logout() {
    setPreAuthToken(null);
    end();
  }

  return (
    <AdminAuthContext.Provider value={{ admin, totpRequired: !!preAuthToken, loading, login, verifyTotp, logout }}>
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth() {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) throw new Error("useAdminAuth must be used within AdminAuthProvider");
  return ctx;
}
