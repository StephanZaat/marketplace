import { useCallback, useEffect, useState } from "react";
import api, { ListingDetail } from "../api";
import { apiStatus } from "../lib/apiError";
import { markViewed, wasViewed } from "../lib/viewedListings";

type State = { status: "loading" } | { status: "missing" } | { status: "failed" } | { status: "ready"; listing: ListingDetail };

/** One ad. With `countView`, the first look from this browser counts as a view. */
export function useListing(id: string, countView: boolean) {
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let outdated = false;
    setState({ status: "loading" });
    const track = countView && !wasViewed(id);
    api.get<ListingDetail>(`/listings/${id}${track ? "" : "?no_track=true"}`).then(
      ({ data }) => {
        if (track) markViewed(id);
        if (!outdated) setState({ status: "ready", listing: data });
      },
      (err) => { if (!outdated) setState({ status: apiStatus(err) === 404 ? "missing" : "failed" }); }
    );
    return () => { outdated = true; };
  }, [id, countView, attempt]);

  const change = useCallback((changes: Partial<ListingDetail>) => {
    setState((s) => (s.status === "ready" ? { ...s, listing: { ...s.listing, ...changes } } : s));
  }, []);

  return { state, change, retry: () => setAttempt((n) => n + 1) };
}
