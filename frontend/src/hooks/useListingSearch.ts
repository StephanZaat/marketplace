import { useCallback, useEffect, useRef, useState } from "react";
import api, { Listing } from "../api";

export const PAGE_SIZE = 24; // 6 rows × 4 cols

interface SearchState {
  listings: Listing[];
  hasMore: boolean;
  status: "loading" | "ready" | "error";
}

const START: SearchState = { listings: [], hasMore: false, status: "loading" };

/**
 * The ads for a query string, page by page. A new query drops whatever the previous
 * one still had under way. After an error nothing is fetched until `loadMore` is
 * called again, which then continues where it stopped.
 */
export function useListingSearch(query: string) {
  const [state, setState] = useState<SearchState>(START);
  const running = useRef<AbortController | null>(null);

  const load = useCallback((skip: number) => {
    running.current?.abort();
    const { signal } = (running.current = new AbortController());
    setState((prev) => ({ ...(skip ? prev : START), status: "loading" }));
    api.get<Listing[]>(`/listings?${query}&skip=${skip}&limit=${PAGE_SIZE}`, { signal }).then(
      ({ data }) => {
        if (signal.aborted) return;
        setState((prev) => ({
          listings: skip ? [...prev.listings, ...data] : data, hasMore: data.length === PAGE_SIZE, status: "ready",
        }));
      },
      () => { if (!signal.aborted) setState((prev) => ({ ...prev, status: "error" })); }
    );
  }, [query]);

  useEffect(() => {
    load(0);
    return () => running.current?.abort();
  }, [load]);

  const loadMore = useCallback(() => load(state.listings.length), [load, state.listings.length]);
  return { ...state, loadMore };
}
