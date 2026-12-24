import { useState } from "react";
import { Star } from "lucide-react";
import toast from "react-hot-toast";
import api, { PendingRating } from "../api";
import { useLang } from "../contexts/LanguageContext";
import { useAction } from "../hooks/useAction";
import Modal from "./Modal";

interface Props {
  pending: PendingRating;
  onDismiss: () => void;   // skip / close without rating
  onSubmitted: () => void; // rating saved
}

type ScoreKey = "score_description" | "score_communication" | "score_exchange" | "score_overall";

function StarPicker({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  const { t } = useLang();
  const [hover, setHover] = useState(0);
  return (
    <div role="group" aria-label={label}>
      <p className="text-sm font-medium text-gray-700 mb-1.5">{label}</p>
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((s) => (
          <button
            key={s}
            type="button"
            aria-label={`${label}: ${t.starsOf5.replace("{n}", String(s))}`}
            aria-pressed={s === value}
            onMouseEnter={() => setHover(s)}
            onMouseLeave={() => setHover(0)}
            onClick={() => onChange(s)}
            className="p-0.5 transition-transform hover:scale-110"
          >
            <Star className={`w-7 h-7 transition-colors ${s <= (hover || value) ? "text-amber-400 fill-amber-400" : "text-gray-300"}`} />
          </button>
        ))}
      </div>
    </div>
  );
}

export default function RatingModal({ pending, onDismiss, onSubmitted }: Props) {
  const { t } = useLang();
  const { run, busy, error } = useAction();
  const [scores, setScores] = useState<Partial<Record<ScoreKey, number>>>({});

  const questions: [ScoreKey, string][] = pending.role === "buyer_rating_seller"
    ? [["score_description", t.ratingDescription], ["score_communication", t.ratingCommunication], ["score_exchange", t.ratingExchange]]
    : [["score_overall", t.ratingOverall]];
  const complete = questions.every(([key]) => scores[key]);

  const submit = async () => {
    const rating = { listing_id: pending.listing_id, ratee_id: pending.other_user_id, role: pending.role, ...scores };
    if (await run(() => api.post("/ratings", rating), t.ratingFailed)) {
      toast.success(t.ratingSaved);
      onSubmitted();
    }
  };

  return (
    <Modal title={t.rateUser} onClose={onDismiss} error={error}>
      <p className="text-sm text-gray-500 -mt-2 mb-4">{pending.other_user_name || t.unknownUser} · {pending.listing_title}</p>
      <div className="space-y-4">
        {questions.map(([key, label]) => (
          <StarPicker key={key} label={label} value={scores[key] ?? 0} onChange={(v) => setScores((s) => ({ ...s, [key]: v }))} />
        ))}
      </div>
      <div className="flex gap-3 mt-6">
        <button type="button" onClick={onDismiss} className="flex-1 btn-secondary text-sm">{t.ratingSkip}</button>
        <button type="button" onClick={submit} disabled={!complete || busy} className="flex-1 btn-primary text-sm">
          {busy ? t.submitting : t.ratingSubmit}
        </button>
      </div>
    </Modal>
  );
}
