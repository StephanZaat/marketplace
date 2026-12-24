import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import adminApi from "../../adminApi";

export const PAGE_LIMIT = 25;

/** A page of an admin list, driven by the address: ?page= and the given filters (?q=, ?status=, …). */
export function usePagedList<T>(url: string, filterKeys: string[] = []) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [items, setItems] = useState<T[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [reloads, setReloads] = useState(0);

  const page = Number(searchParams.get("page") || 1);
  const params = new URLSearchParams({ page: String(page), limit: String(PAGE_LIMIT) });
  for (const key of filterKeys) if (searchParams.get(key)) params.set(key, searchParams.get(key)!);
  const query = params.toString();

  useEffect(() => {
    let outdated = false;
    setLoading(true);
    adminApi.get(url, { params: Object.fromEntries(new URLSearchParams(query)) }).then(
      ({ data }) => { if (!outdated) { setItems(data.items); setTotal(data.total); setLoading(false); } },
      () => { if (!outdated) setLoading(false); } // adminApi says what went wrong
    );
    return () => { outdated = true; };
  }, [url, query, reloads]);

  /** `replace` while typing, so Back doesn't go letter by letter. */
  function setParam(key: string, value: string, replace = false) {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value); else next.delete(key);
    if (key !== "page") next.delete("page");
    setSearchParams(next, { replace });
  }

  const reload = useCallback(() => setReloads((n) => n + 1), []);
  return { items, setItems, total, setTotal, loading, page, setParam, reload, get: (key: string) => searchParams.get(key) ?? "" };
}
