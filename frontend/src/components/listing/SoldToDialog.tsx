import { useState } from "react";
import { ConversationSummary } from "../../api";
import { useLang } from "../../contexts/LanguageContext";
import Modal from "../Modal";

interface Props {
  conversations: ConversationSummary[];
  /** The conversation with the buyer, or null when it was sold to someone else */
  onChoose: (conversationId: string | null) => void;
  onClose: () => void;
  busy: boolean;
  error: string | null;
}

/** Always asked, also with one conversation: whoever wrote isn't necessarily the buyer. */
export default function SoldToDialog({ conversations, onChoose, onClose, busy, error }: Props) {
  const { t } = useLang();
  const [selected, setSelected] = useState<string | null>(null);
  return (
    <Modal title={t.soldToTitle} onClose={onClose} error={error}>
      <p className="text-sm text-gray-500 mb-3">{t.soldToSubtitle}</p>
      <div className="space-y-1 mb-5 max-h-64 overflow-y-auto">
        {conversations.map((c) => (
          <label key={c.conversation_id} className="flex items-center gap-3 cursor-pointer p-2 rounded-lg hover:bg-gray-50 text-sm text-gray-800 font-medium">
            <input type="radio" name="soldTo" checked={selected === c.conversation_id} onChange={() => setSelected(c.conversation_id)} className="w-4 h-4 text-ocean-600" />
            {c.buyer_name || t.unknownUser}
          </label>
        ))}
      </div>
      <div className="flex gap-3">
        <button type="button" onClick={() => onChoose(selected)} disabled={!selected || busy} className="flex-1 btn-primary">{t.soldToConfirm}</button>
        <button type="button" onClick={() => onChoose(null)} disabled={busy} className="flex-1 btn-secondary text-sm">{t.soldToSkip}</button>
      </div>
    </Modal>
  );
}
