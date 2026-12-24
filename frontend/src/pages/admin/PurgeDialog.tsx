import React, { useState } from "react";
import { Loader2 } from "lucide-react";
import Modal from "../../components/Modal";
import { apiErrorMessage } from "../../lib/apiError";

export interface PurgeResult {
  users?: number;
  listings: number;
  conversations: number;
  images: number;
}

type Phase = "confirm" | "running" | "done";

/**
 * Confirm → progress → result, all in one dialog, so a purge always ends on a
 * visible summary instead of a toast that's easy to miss.
 */
export default function PurgeDialog({
  title,
  description,
  onRun,
  onClose,
}: {
  title: string;
  description: React.ReactNode;
  onRun: (reason: string) => Promise<PurgeResult>;
  onClose: (purged: boolean) => void;
}) {
  const [phase, setPhase] = useState<Phase>("confirm");
  const [reason, setReason] = useState("spam");
  const [result, setResult] = useState<PurgeResult | null>(null);
  const [error, setError] = useState("");

  async function run() {
    setPhase("running");
    setError("");
    try {
      setResult(await onRun(reason));
      setPhase("done");
    } catch (err) {
      setError(apiErrorMessage(err, "Purge failed. Nothing was deleted, or only partly; reload to check."));
      setPhase("confirm");
    }
  }

  const close = () => { if (phase !== "running") onClose(phase === "done"); };

  if (phase === "done" && result) {
    return (
      <Modal title="Purge complete" onClose={close} className="max-w-md">
        <ul className="text-sm text-gray-700 space-y-1 mb-6">
          {result.users !== undefined && <li><strong>{result.users}</strong> users deleted and their emails blocked</li>}
          {result.users === undefined && <li>Account deleted and email blocked from signing up again</li>}
          <li><strong>{result.listings}</strong> listings deleted</li>
          <li><strong>{result.images}</strong> photos removed from storage</li>
          <li><strong>{result.conversations}</strong> conversations deleted</li>
        </ul>
        <button autoFocus onClick={close} className="btn-primary w-full">Done</button>
      </Modal>
    );
  }

  return (
    <Modal title={title} onClose={close} error={error} className="max-w-md">
      <div className="text-sm text-gray-600 mb-4">{description}</div>
      <label className="block text-sm mb-5">
        <span className="block font-medium text-gray-700 mb-1">Reason <span className="font-normal text-gray-400">(shown in the blocked-emails list)</span></span>
        <input className="input text-sm" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} disabled={phase === "running"} />
      </label>
      <div className="flex gap-3">
        <button
          onClick={run}
          disabled={phase === "running"}
          className="flex-1 inline-flex items-center justify-center gap-2 bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-semibold py-2 px-4 rounded-lg transition-colors"
        >
          {phase === "running" ? <><Loader2 className="w-4 h-4 animate-spin" /> Purging…</> : "Purge permanently"}
        </button>
        <button onClick={close} disabled={phase === "running"} className="flex-1 btn-secondary">Cancel</button>
      </div>
    </Modal>
  );
}
