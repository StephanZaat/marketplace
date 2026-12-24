import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api, { Listing, ListingDetail, catName } from "../../api";
import { useLang } from "../../contexts/LanguageContext";
import ListingCard from "../ListingCard";

export default function RelatedListings({ listing }: { listing: ListingDetail }) {
  const { t, lang } = useLang();
  const [related, setRelated] = useState<Listing[]>([]);
  const { slug } = listing.category;

  useEffect(() => {
    let outdated = false;
    api.get<Listing[]>(`/listings?category=${slug}&limit=5`).then(
      (r) => { if (!outdated) setRelated(r.data.filter((l) => l.id !== listing.id).slice(0, 4)); },
      () => {} // optional
    );
    return () => { outdated = true; };
  }, [listing.id, slug]);

  if (related.length === 0) return null;
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 mt-10 mb-8">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold text-gray-900">{t.moreIn} {catName(listing.category, lang)}</h2>
        <Link to={`/c/${slug}`} className="text-sm text-ocean-600 hover:text-ocean-700 font-medium">{t.viewAll}</Link>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {related.map((l) => <ListingCard key={l.id} listing={l} />)}
      </div>
    </div>
  );
}
