import { Link } from "react-router-dom";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { Calendar, Edit } from "lucide-react";
import { User, UserRatingStats } from "../../api";
import { useLang } from "../../contexts/LanguageContext";
import { initial } from "../../lib/initial";
import { LANGUAGES } from "../../lib/labels";
import LocationMap from "../LocationMap";
import SellerContact from "../SellerContact";
import StarDisplay from "../StarDisplay";

interface Props {
  profile: User;
  isMe: boolean;
  ratings: UserRatingStats | null;
}

/** Who this is: photo, name, rating, languages, area and public numbers. */
export default function ProfileHeader({ profile, isMe, ratings }: Props) {
  const { t, lang } = useLang();
  const name = profile.full_name || t.unknownUser;
  const seller = ratings?.as_seller;
  const spoken = (profile.languages ?? "").split(",").map((l) => l.trim());
  const editLink = "btn-secondary text-sm gap-1.5 whitespace-nowrap";

  return (
    <>
      <div className="card p-4 sm:p-6 mb-6">
        <div className="flex items-center sm:items-start gap-3 sm:gap-5">
          {profile.avatar_url ? (
            <img src={profile.avatar_url} alt="" className="shrink-0 w-14 h-14 sm:w-20 sm:h-20 rounded-full object-cover" />
          ) : (
            <div aria-hidden className="shrink-0 w-14 h-14 sm:w-20 sm:h-20 rounded-full bg-ocean-100 text-ocean-600 flex items-center justify-center text-2xl sm:text-3xl font-bold">
              {initial(profile.full_name)}
            </div>
          )}
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <h1 className="text-lg sm:text-xl font-bold text-gray-900 break-words min-w-0">{name}</h1>
              {isMe && (
                <Link to="/settings" className={`${editLink} shrink-0 hidden sm:inline-flex`}>
                  <Edit className="w-3.5 h-3.5" aria-hidden /> {t.editProfile}
                </Link>
              )}
            </div>
            {seller?.avg_overall != null && (
              <div className="mt-1"><StarDisplay rating={seller.avg_overall} count={seller.count} size="sm" /></div>
            )}
            <div className="flex flex-wrap gap-1.5 mt-1.5 empty:hidden">
              {LANGUAGES.filter((l) => spoken.includes(l.value)).map((l) => (
                <span key={l.value} className="inline-flex items-center gap-1 text-xs text-gray-500 bg-gray-100 rounded-full px-2 py-0.5">
                  <span aria-hidden>{l.flag}</span> {t[l.label]}
                </span>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-3 sm:gap-4 mt-2 sm:mt-3 text-xs text-gray-500">
              {profile.location && <LocationMap location={profile.location} className="text-xs text-gray-500" />}
              <span className="flex items-center gap-1">
                <Calendar className="w-3 h-3" aria-hidden /> {t.joined}{" "}
                {format(new Date(profile.created_at), "MMMM yyyy", { locale: lang === "es" ? es : undefined })}
              </span>
            </div>
          </div>
        </div>
        <SellerContact seller={profile} isOwner={isMe} />
        {isMe && (
          <Link to="/settings" className={`${editLink} w-full justify-center mt-3 sm:hidden`}>
            <Edit className="w-3.5 h-3.5" aria-hidden /> {t.editProfile}
          </Link>
        )}
      </div>

      {seller && seller.count > 0 && (
        <div className="card p-3 mb-4 flex items-center gap-4 flex-wrap text-xs">
          <span className="text-gray-500 font-medium shrink-0">{t.sellerRatings} ({seller.count})</span>
          {([
            [t.ratingDescription, seller.avg_description],
            [t.ratingCommunication, seller.avg_communication],
            [t.ratingExchange, seller.avg_exchange],
          ] as const).map(([label, avg]) => (
            <div key={label} className="flex items-center gap-1">
              <span className="text-gray-500">{label}</span>
              {avg != null && <StarDisplay rating={avg} size="sm" showCount={false} />}
              <span className="font-semibold text-gray-700">{avg?.toFixed(1) ?? "–"}</span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
