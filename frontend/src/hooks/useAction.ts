import { useCallback, useState } from "react";
import { useLang } from "../contexts/LanguageContext";
import { apiStatus } from "../lib/apiError";

/**
 * Runs something the user asked for: `busy` while it runs, `error` with a sentence
 * for the user when it fails. `run` returns whether it worked. `byStatus` gives
 * another sentence for a specific HTTP status.
 */
export function useAction() {
  const { t } = useLang();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (action: () => Promise<unknown>, failed: string, byStatus: Record<number, string> = {}) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      return true;
    } catch (err) {
      const status = apiStatus(err);
      setError(!status ? t.noConnection : byStatus[status] ?? (status === 429 ? t.otpTooManyRequests : failed));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const clearError = useCallback(() => setError(null), []);
  return { run, busy, error, clearError };
}
