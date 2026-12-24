import { Link } from "react-router-dom";
import { User } from "../../api";
import { useLang } from "../../contexts/LanguageContext";
import { initial } from "../../lib/initial";
import { LANGUAGES } from "../../lib/labels";
import LocationMap from "../LocationMap";
import SellerContact from "../SellerContact";
import StarDisplay from "../StarDisplay";

export default function SellerCard({ seller, isOwner }: { seller: User; isOwner: boolean }) {
  const { t } = useLang();
  const spoken = (seller.languages ?? "").split(",").map((l) => l.trim());
  return (
    <div className="card p-4">
      <h2 className="font-semibold text-gray-900 mb-3">{t.seller}</h2>
      <Link to={`/profile/${seller.id}`} className="flex items-center gap-3 hover:opacity-80 transition-opacity">
        {seller.avatar_url ? (
          <img src={seller.avatar_url} alt="" className="w-10 h-10 rounded-full object-cover" />
        ) : (
          <div className="w-10 h-10 rounded-full bg-ocean-100 text-ocean-600 flex items-center justify-center font-semibold text-sm" aria-hidden>
            {initial(seller.full_name)}
          </div>
        )}
        <div>
          <div className="font-medium text-gray-900 text-sm">{seller.full_name || t.unknownUser}</div>
          <div className="flex flex-wrap gap-1.5 mt-0.5">
            {LANGUAGES.filter((l) => spoken.includes(l.value)).map((l) => (
              <span key={l.value} className="flex items-center gap-0.5 text-xs text-gray-500">
                <span className="text-sm leading-none" aria-hidden>{l.flag}</span>
                {t[l.label]}
              </span>
            ))}
          </div>
        </div>
      </Link>
      {(seller.location || seller.avg_rating != null) && (
        <div className="mt-2 flex items-center gap-2 flex-wrap">
          {seller.location && <LocationMap location={seller.location} className="text-xs text-gray-500" />}
          {seller.avg_rating != null && <StarDisplay rating={seller.avg_rating} count={seller.rating_count} size="xs" />}
        </div>
      )}
      <SellerContact seller={seller} isOwner={isOwner} />
    </div>
  );
}
