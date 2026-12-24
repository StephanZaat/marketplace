import { useCallback, useEffect, useState } from "react";
import api from "../api";

/**
 * The categories someone gets a daily email about. `selected` stays null until the
 * list has loaded: saving before that would wipe what they had.
 */
export function useCategoryAlerts(enabled: boolean) {
  const [selected, setSelected] = useState<Set<string> | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    if (!enabled) return;
    setFailed(false);
    api.get<string[]>("/alerts/categories").then((r) => setSelected(new Set(r.data)), () => setFailed(true));
  }, [enabled]);
  useEffect(load, [load]);

  const save = async () => {
    if (selected) await api.put("/alerts/categories", [...selected]);
  };

  return { selected, setSelected, failed, reload: load, save };
}

export type CategoryAlerts = ReturnType<typeof useCategoryAlerts>;
