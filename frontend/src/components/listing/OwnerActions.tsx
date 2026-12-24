import { ReactNode, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle, Clock, Edit, QrCode, RefreshCw, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import api, { ConversationSummary, ListingDetail, ListingStatus } from "../../api";
import { useLang } from "../../contexts/LanguageContext";
import { useAction } from "../../hooks/useAction";
import RatingPrompt from "../RatingPrompt";
import DeleteDialog from "./DeleteDialog";
import SoldToDialog from "./SoldToDialog";

/** What sellers can do with their own ad. */
export default function OwnerActions({ listing, onChange }: { listing: ListingDetail; onChange: (changes: Partial<ListingDetail>) => void }) {
  const { t } = useLang();
  const { run, busy, error, clearError } = useAction();
  const [deleting, setDeleting] = useState(false);
  const [buyers, setBuyers] = useState<ConversationSummary[] | null>(null);
  const [askRating, setAskRating] = useState(false);
  const { id, status } = listing;
  const forSale = status === "active" || status === "reserved";

  const update = async (request: () => Promise<unknown>, newStatus: ListingStatus, done: string) => {
    const ok = await run(request, t.failedToUpdateListing);
    if (ok) {
      onChange({ status: newStatus });
      toast.success(done);
    }
    return ok;
  };
  const setStatus = (newStatus: ListingStatus, done: string) =>
    update(() => api.patch(`/listings/${id}`, { status: newStatus }), newStatus, done);

  const markSold = async () => {
    let found: ConversationSummary[] = [];
    const ok = await run(async () => {
      found = (await api.get<ConversationSummary[]>(`/messages/by-listing/${id}`)).data;
    }, t.failedToUpdateListing);
    if (!ok) return;
    if (found.length > 0) setBuyers(found);
    else await setStatus("sold", t.markedAsSold);
  };

  const soldTo = async (conversationId: string | null) => {
    const ok = conversationId
      ? await update(() => api.patch(`/listings/${id}`, { status: "sold", sold_to_conversation_id: conversationId }), "sold", t.markedAsSold)
      : await setStatus("sold", t.markedAsSold);
    if (!ok) return;
    setBuyers(null);
    if (conversationId) setAskRating(true);
  };

  const action = (label: string, icon: ReactNode, onClick: () => void, colour = "") => (
    <button type="button" onClick={onClick} disabled={busy} className={`btn-secondary w-full disabled:opacity-50 ${colour}`}>{icon} {label}</button>
  );
  const blue = "text-ocean-700 border-ocean-200 hover:bg-ocean-50";

  return (
    <div className="space-y-2">
      {forSale && action(t.markAsSold, <CheckCircle className="w-4 h-4" />, markSold)}
      {status === "active" && action(t.markAsReserved, <Clock className="w-4 h-4" />, () => setStatus("reserved", t.markedAsReserved))}
      {status === "reserved" && action(t.removeReservation, <Clock className="w-4 h-4" />, () => setStatus("active", t.markedAsActive), "text-amber-700 border-amber-200 hover:bg-amber-50")}
      {status === "sold" && action(t.relistActive, <CheckCircle className="w-4 h-4" />, () => setStatus("active", t.markedAsActive), blue)}
      {status === "pending" && <p className="text-xs text-sky-700 bg-sky-50 rounded-lg px-3 py-2">{t.pendingNote}</p>}
      {status === "expired" && (
        <>
          <p className="text-xs text-red-600 bg-red-50 rounded-lg px-3 py-2">{t.expiredNote}</p>
          {action(t.renewListing, <RefreshCw className="w-4 h-4" />, () => update(() => api.post(`/listings/${id}/renew`), "active", t.listingRenewed), blue)}
        </>
      )}
      {error && !buyers && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {forSale && (
        <Link to={`/listings/${id}/qr`} className="btn-secondary w-full"><QrCode className="w-4 h-4" /> {t.printQr}</Link>
      )}
      <Link to={`/listings/${id}/edit`} className="btn-secondary w-full"><Edit className="w-4 h-4" /> {t.editListing}</Link>
      <button type="button" onClick={() => setDeleting(true)} className="w-full flex items-center justify-center gap-2 py-2 text-red-500 hover:text-red-700 text-sm font-medium">
        <Trash2 className="w-4 h-4" /> {t.delete}
      </button>

      {deleting && <DeleteDialog listingId={id} sellerId={listing.seller_id} onClose={() => setDeleting(false)} />}
      {buyers && (
        <SoldToDialog conversations={buyers} onChoose={soldTo} onClose={() => { setBuyers(null); clearError(); }} busy={busy} error={error} />
      )}
      {askRating && <RatingPrompt />}
    </div>
  );
}
