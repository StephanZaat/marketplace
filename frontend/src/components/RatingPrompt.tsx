import { useEffect, useState } from "react";
import api, { PendingRating } from "../api";
import RatingModal from "./RatingModal";

// Skipped during this visit: don't ask again on the next page.
const skipped = new Set<string>();

/** Asks for the ratings that are still open, one after the other. Loads them once, when shown. */
export default function RatingPrompt() {
  const [pending, setPending] = useState<PendingRating[]>([]);

  useEffect(() => {
    let cancelled = false;
    api.get<PendingRating[]>("/ratings/pending").then(
      (r) => { if (!cancelled) setPending(r.data.filter((p) => !skipped.has(p.conversation_id))); },
      () => {} // rating is optional, the next visit asks again
    );
    return () => { cancelled = true; };
  }, []);

  if (pending.length === 0) return null;
  const [current] = pending;
  const next = () => setPending((all) => all.slice(1));
  return (
    <RatingModal
      key={current.conversation_id}
      pending={current}
      onDismiss={() => { skipped.add(current.conversation_id); next(); }}
      onSubmitted={next}
    />
  );
}
