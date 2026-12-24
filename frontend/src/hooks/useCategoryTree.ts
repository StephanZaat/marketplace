import { useCallback, useEffect, useState } from "react";
import api, { CategoryTree } from "../api";

let cached: Promise<CategoryTree[]> | null = null;

/** The category tree, fetched once per visit, for pages that can't do without it. */
export function useCategoryTreeState() {
  const [tree, setTree] = useState<CategoryTree[]>([]);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    cached ??= api.get<CategoryTree[]>("/categories/tree").then((r) => r.data);
    cached.then(
      (data) => { if (!cancelled) setTree(data); },
      () => {
        cached = null; // try again on the next page
        if (!cancelled) setFailed(true);
      }
    );
    return () => { cancelled = true; };
  }, [attempt]);
  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  return { tree, failed, reload };
}

/** Just the tree: empty while loading or when that fails. */
export function useCategoryTree(): CategoryTree[] {
  return useCategoryTreeState().tree;
}

/** For tests: forget what was fetched. */
export function resetCategoryTree() {
  cached = null;
}
