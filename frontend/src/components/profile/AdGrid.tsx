import { ReactNode, useState } from "react";
import toast from "react-hot-toast";
import { LucideIcon } from "lucide-react";
import { Listing } from "../../api";
import { useLang } from "../../contexts/LanguageContext";
import { apiErrorMessage } from "../../lib/apiError";
import ListingCard from "../ListingCard";

interface Props {
  ads: Listing[];
  empty: ReactNode;
  emptyIcon?: LucideIcon;
  /** A button under every ad, such as "Relist" */
  action?: { label: string; run: (ad: Listing) => Promise<void> };
}

/** The ads on one tab of a profile. */
export default function AdGrid({ ads, empty, emptyIcon: Icon, action }: Props) {
  if (!ads.length) {
    return (
      <div className="card p-10 text-center text-gray-500">
        {Icon && <Icon className="w-10 h-10 mx-auto mb-3 opacity-20" aria-hidden />}
        {empty}
      </div>
    );
  }
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
      {ads.map((ad) => (
        <div key={ad.id}>
          <ListingCard listing={ad} />
          {action && <ActionButton label={action.label} run={() => action.run(ad)} />}
        </div>
      ))}
    </div>
  );
}

function ActionButton({ label, run }: { label: string; run: () => Promise<void> }) {
  const { t } = useLang();
  const [busy, setBusy] = useState(false);
  const handleClick = async () => {
    setBusy(true);
    try {
      await run();
    } catch (err) {
      toast.error(apiErrorMessage(err, t.actionFailed));
      setBusy(false);
    }
  };
  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={busy}
      className="mt-1 w-full text-xs text-ocean-600 hover:text-ocean-800 hover:bg-ocean-50 border border-ocean-200 rounded-lg py-2 transition-colors disabled:opacity-50"
    >
      {label}
    </button>
  );
}
