import { FormEvent, useState } from "react";
import { CheckCircle } from "lucide-react";
import api from "../../api";
import { useLang } from "../../contexts/LanguageContext";
import { useAction } from "../../hooks/useAction";
import Modal from "../Modal";

export default function ReportDialog({ listingId, onClose }: { listingId: string; onClose: () => void }) {
  const { t } = useLang();
  const { run, busy, error } = useAction();
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [done, setDone] = useState(false);
  const reasons = [
    ["spam", t.reportSpam], ["offensive", t.reportOffensive], ["scam", t.reportScam],
    ["wrong_category", t.reportWrongCategory], ["already_sold", t.reportAlreadySold], ["other", t.reportOther],
  ];

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const report = { reason, details: details.trim() || null };
    if (await run(() => api.post(`/reports/listings/${listingId}`, report), t.failedToSubmitReport)) setDone(true);
  };

  if (done) {
    return (
      <Modal title={t.reportSubmitted} onClose={onClose}>
        <div className="text-center">
          <CheckCircle className="w-10 h-10 text-green-500 mx-auto mb-3" aria-hidden />
          <p className="text-sm text-gray-500 mb-4">{t.reportThanks}</p>
          <button type="button" onClick={onClose} className="btn-primary px-6">{t.close}</button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title={t.reportListing2} onClose={onClose} error={error}>
      <form onSubmit={submit}>
        <div className="space-y-3 mb-4">
          {reasons.map(([value, label]) => (
            <label key={value} className="flex items-center gap-3 cursor-pointer text-sm text-gray-700 hover:text-gray-900">
              <input type="radio" name="reason" value={value} checked={reason === value} onChange={() => setReason(value)} className="w-4 h-4 text-ocean-600" />
              {label}
            </label>
          ))}
        </div>
        <textarea
          aria-label={t.reportAdditionalDetails}
          placeholder={t.reportAdditionalDetails}
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          maxLength={2000}
          rows={2}
          className="input text-sm resize-none mb-4"
        />
        <div className="flex gap-3">
          <button type="submit" disabled={!reason || busy} className="flex-1 btn-primary">{busy ? t.submitting : t.submitReport}</button>
          <button type="button" onClick={onClose} className="flex-1 btn-secondary">{t.cancel}</button>
        </div>
      </form>
    </Modal>
  );
}
