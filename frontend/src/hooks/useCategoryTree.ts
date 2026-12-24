import { useEffect, useState } from "react";
import api, { CategoryTree } from "../api";

let cached: Promise<CategoryTree[]> | null = null;

/** The category tree, fetched once per visit. Empty while loading or when that fails. */
export function useCategoryTree(): CategoryTree[] {
  const [tree, setTree] = useState<CategoryTree[]>([]);
  useEffect(() => {
    let cancelled = false;
    cached ??= api.get<CategoryTree[]>("/categories/tree").then((r) => r.data);
    cached.then(
      (data) => { if (!cancelled) setTree(data); },
      () => { cached = null; } // try again on the next page
    );
    return () => { cancelled = true; };
  }, []);
  return tree;
}

/** For tests: forget what was fetched. */
export function resetCategoryTree() {
  cached = null;
}
