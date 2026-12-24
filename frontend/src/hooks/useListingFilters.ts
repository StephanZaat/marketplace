import { useCallback, useMemo } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";

const FILTERS = ["condition", "location", "min_price", "max_price", "free"];

/** The search page's state lives in the address, so it can be shared and Back works. */
export function useListingFilters() {
  const [params, setParams] = useSearchParams();
  const { slug } = useParams<{ slug?: string }>();
  const navigate = useNavigate();

  const category = slug ?? params.get("category") ?? "";
  const get = (key: string) => params.get(key) ?? "";
  const [sortBy, sortDir] = (get("sort") || "date-desc").split("-");

  /** Change several values at once; empty removes. Use `replace` while typing. */
  const set = useCallback((changes: Record<string, string>, replace = false) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      for (const [key, value] of Object.entries(changes)) {
        if (value) next.set(key, value); else next.delete(key);
      }
      return next;
    }, { replace });
  }, [setParams]);

  const active = [...params.keys()].filter((k) => params.get(k) && (FILTERS.includes(k) || k.startsWith("attr_")));

  // What the API needs. Without category and attributes it also gives the counts per category.
  const { query, countsQuery } = useMemo(() => {
    const counts = new URLSearchParams();
    for (const key of ["q", "condition", "location"]) if (params.get(key)) counts.set(key, params.get(key)!);
    for (const key of ["min_price", "max_price"]) {
      const value = params.get("free") === "1" ? "0" : params.get(key);
      if (value) counts.set(key, value);
    }
    const all = new URLSearchParams(counts);
    if (category) all.set("category", category);
    params.forEach((value, key) => { if (key.startsWith("attr_") && value) all.set(key, value); });
    all.set("sort_by", sortBy);
    all.set("sort_dir", sortDir);
    return { query: all.toString(), countsQuery: counts.toString() };
  }, [params, category, sortBy, sortDir]);

  /** Attribute filters belong to a category, so they go when it changes. */
  const goToCategory = (to: string, replace = false) => {
    const next = new URLSearchParams(params);
    for (const key of [...next.keys()]) if (key.startsWith("attr_") || key === "category") next.delete(key);
    const rest = next.toString();
    navigate(`${to ? `/c/${to}` : "/listings"}${rest ? `?${rest}` : ""}`, { replace });
  };

  return {
    category, sortBy, sortDir, get, set, query, countsQuery, goToCategory,
    activeCount: new Set(active.map((k) => (/price|free/.test(k) ? "price" : k))).size,
    clear: () => set(Object.fromEntries(active.map((k) => [k, ""]))),
  };
}

export type ListingFilters = ReturnType<typeof useListingFilters>;
