import { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { useLang } from "../contexts/LanguageContext";
import { loginUrl } from "../lib/loginRedirect";

/** Pages that need a user. Waits until the session is checked before deciding. */
export default function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const { t } = useLang();
  const { pathname, search } = useLocation();
  if (user) return <>{children}</>;
  if (loading) return <p className="py-20 text-center text-gray-400">{t.loading}</p>;
  return <Navigate to={loginUrl(pathname + search)} replace />;
}
