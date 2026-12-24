import { ReactNode } from "react";
import { Calendar, Eye, Heart } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { es } from "date-fns/locale";
import { ListingDetail } from "../../api";
import { useLang } from "../../contexts/LanguageContext";
import LocationMap from "../LocationMap";

/** Where, since when, and how many people looked at or liked it. */
export default function ListingFacts({ listing }: { listing: ListingDetail }) {
  const { t, lang } = useLang();
  const location = listing.seller.location || listing.location;
  const listed = formatDistanceToNow(new Date(listing.created_at), { addSuffix: true, locale: lang === "es" ? es : undefined });
  const counted = (n: number, one: string, more: string) => (n === 1 ? one : more).replace("{n}", String(n));
  const fact = (icon: ReactNode, text: string) => <div className="flex items-center gap-2">{icon} {text}</div>;

  return (
    <div className="space-y-1.5 text-sm text-gray-500 mb-4">
      {location && <LocationMap location={location} className="text-sm text-gray-500" />}
      {fact(<Calendar className="w-4 h-4 shrink-0" />, t.listedAgo.replace("{time}", listed))}
      {fact(<Eye className="w-4 h-4 shrink-0" />, counted(listing.view_count, t.viewCount, t.viewCountPlural))}
      {fact(<Heart className="w-4 h-4 shrink-0 text-red-400" />, counted(listing.favorite_count, t.favoriteCount, t.favoriteCountPlural))}
    </div>
  );
}
