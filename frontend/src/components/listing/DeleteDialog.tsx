import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import api from "../../api";
import { useLang } from "../../contexts/LanguageContext";
import { useAction } from "../../hooks/useAction";
import Modal from "../Modal";

export default function DeleteDialog({ listingId, sellerId, onClose }: { listingId: string; sellerId: string; onClose: () => void }) {
  const { t } = useLang();
  const navigate = useNavigate();
  const { run, busy, error } = useAction();

  const remove = async () => {
    if (await run(() => api.delete(`/listings/${listingId}`), t.failedToDeleteListing)) {
      toast.success(t.listingDeleted);
      navigate(`/profile/${sellerId}`);
    }
  };

  return (
    <Modal title={t.deleteListing} onClose={onClose} error={error}>
      <p className="text-sm text-gray-500 mb-6">{t.deleteConfirm}</p>
      <div className="flex gap-3">
        <button type="button" onClick={remove} disabled={busy}
          className="flex-1 bg-red-500 hover:bg-red-600 text-white font-medium py-2 px-4 rounded-lg transition-colors disabled:opacity-50">
          {t.delete}
        </button>
        <button type="button" onClick={onClose} className="flex-1 btn-secondary">{t.cancel}</button>
      </div>
    </Modal>
  );
}
