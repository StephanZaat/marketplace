import { useCallback, useEffect, useState } from "react";
import { apiStatus } from "../lib/apiError";

/**
 * A login kept in localStorage. The token is only dropped when the server says it
 * is no longer valid (401): a lost connection or a deploy must not log anyone out,
 * so then we keep `loading` and try again.
 */
export function useSession<U>(storageKey: string, fetchUser: () => Promise<U>) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(storageKey));
  const [user, setUser] = useState<U | null>(null);
  const [loading, setLoading] = useState(!!token);

  const end = useCallback(() => {
    localStorage.removeItem(storageKey);
    setToken(null);
    setUser(null);
    setLoading(false);
  }, [storageKey]);

  const start = useCallback((newToken: string) => {
    localStorage.setItem(storageKey, newToken);
    setUser(null);
    setLoading(true);
    setToken(newToken);
  }, [storageKey]);

  useEffect(() => {
    if (!token) return;
    let timer: ReturnType<typeof setTimeout>;
    let cancelled = false;
    const load = (attempt: number) => {
      fetchUser().then(
        (u) => { if (!cancelled) { setUser(u); setLoading(false); } },
        (err) => {
          if (cancelled) return;
          if (apiStatus(err) === 401) end();
          else timer = setTimeout(() => load(attempt + 1), Math.min(2000 * 2 ** attempt, 30_000));
        }
      );
    };
    load(0);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  return { token, user, setUser, loading, start, end };
}
