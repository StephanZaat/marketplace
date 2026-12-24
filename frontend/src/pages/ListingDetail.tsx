import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Flag } from "lucide-react";
import { ListingDetail as Ad, catName } from "../api";
import LoadError from "../components/LoadError";
import SEO from "../components/SEO";
import StatusBadge from "../components/StatusBadge";
import AdNotFound from "../components/listing/AdNotFound";
import ListingAttributes from "../components/listing/ListingAttributes";
import ListingFacts from "../components/listing/ListingFacts";
import MessageForm from "../components/listing/MessageForm";
import OwnerActions from "../components/listing/OwnerActions";
import PhotoGallery from "../components/listing/PhotoGallery";
import RelatedListings from "../components/listing/RelatedListings";
import ReportDialog from "../components/listing/ReportDialog";
import SellerCard from "../components/listing/SellerCard";
import { useAuth } from "../contexts/AuthContext";
import { useCurrency } from "../contexts/CurrencyContext";
import { useLang } from "../contexts/LanguageContext";
import { useListing } from "../hooks/useListing";
import { conditionLabel, isFree } from "../lib/labels";

export default function ListingDetail() {
  const { id = "" } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { t, lang } = useLang();
  const { formatPrice } = useCurrency();
  const { state, change, retry } = useListing(id, true);
  const [reporting, setReporting] = useState(false);

  if (state.status === "loading") return <Skeleton />;
  if (state.status === "missing") return <AdNotFound />;
  if (state.status === "failed") return <LoadError onRetry={retry} className="py-20" />;

  const { listing } = state;
  const isOwner = user?.id === listing.seller_id;
  const forSale = listing.status === "active" || listing.status === "reserved";
  const free = isFree(listing.price);
  const photoAlt = [listing.title, catName(listing.category, lang), listing.location, "Aruba"].filter(Boolean).join(" — ");

  return (
    <>
      <SEO
        title={`${listing.title} — AWG ${listing.price}`}
        description={listing.description.slice(0, 160)}
        image={listing.images[0]}
        jsonLd={productLd(listing)}
      />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Breadcrumb listing={listing} />

        <div className="grid grid-cols-1 md:grid-cols-5 gap-8">
          <div className="md:col-span-3 min-w-0">
            <PhotoGallery images={listing.images} thumbnails={listing.thumbnails} alt={photoAlt} />
            <ListingAttributes listing={listing} />
            <div className="mt-6">
              <h2 className="font-semibold text-gray-900 mb-2">{t.description}</h2>
              <p className="text-gray-600 whitespace-pre-wrap break-words text-sm leading-relaxed">{listing.description}</p>
            </div>
          </div>

          <div className="md:col-span-2 space-y-4 min-w-0">
            <div className="card p-5">
              {listing.status !== "active" && <div className="mb-3"><StatusBadge status={listing.status} /></div>}
              <h1 className="text-xl font-bold text-gray-900 mb-2 break-words">{listing.title}</h1>
              <div className={`text-3xl font-bold mb-1 ${free ? "text-green-600" : "text-ocean-600"}`}>
                {free ? t.free : formatPrice(parseFloat(listing.price))}
              </div>
              {listing.is_negotiable && !free && <div className="text-sm text-gray-500 mb-3">{t.priceNegotiable}</div>}
              <div className="flex flex-wrap gap-2 mb-4">
                <span className="text-sm px-2.5 py-1 bg-ocean-50 text-ocean-700 rounded-full font-medium">{catName(listing.category, lang)}</span>
                <span className="text-sm px-2.5 py-1 bg-gray-100 text-gray-700 rounded-full">{conditionLabel(t, listing.condition)}</span>
              </div>
              <ListingFacts listing={listing} />
              {isOwner ? <OwnerActions listing={listing} onChange={change} />
                : forSale ? <MessageForm listing={listing} />
                : <div className="text-center py-4 text-gray-400 text-sm">{t.noLongerAvailable}</div>}
            </div>

            <SellerCard seller={listing.seller} isOwner={isOwner} />

            {!isOwner && (
              <button type="button" onClick={() => setReporting(true)} className="text-xs text-gray-400 hover:text-red-500 flex items-center gap-1 mx-auto transition-colors">
                <Flag className="w-3 h-3" /> {t.reportListing}
              </button>
            )}
          </div>
        </div>
      </div>
      <RelatedListings listing={listing} />
      {reporting && <ReportDialog listingId={listing.id} onClose={() => setReporting(false)} />}
    </>
  );
}

function Breadcrumb({ listing }: { listing: Ad }) {
  const { lang } = useLang();
  const { category } = listing;
  return (
    <nav className="flex items-center gap-2 text-sm text-gray-500 mb-6">
      {[category.parent, category].map((cat) => cat && (
        <span key={cat.slug} className="contents">
          <Link to={`/c/${cat.slug}`} className="hover:text-ocean-600 shrink-0">{catName(cat, lang)}</Link>
          <span>/</span>
        </span>
      ))}
      <span className="text-gray-900 truncate">{listing.title}</span>
    </nav>
  );
}

function Skeleton() {
  return (
    <div className="max-w-5xl mx-auto px-4 py-12 animate-pulse">
      <div className="h-8 bg-gray-200 rounded w-48 mb-8" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="aspect-[4/3] bg-gray-200 rounded-xl" />
        <div className="space-y-4">
          <div className="h-6 bg-gray-200 rounded" />
          <div className="h-10 bg-gray-100 rounded w-1/3" />
        </div>
      </div>
    </div>
  );
}

function productLd(listing: Ad) {
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: listing.title,
    description: listing.description,
    image: listing.images,
    offers: {
      "@type": "Offer",
      price: listing.price,
      priceCurrency: "AWG",
      availability: listing.status === "active" ? "https://schema.org/InStock" : "https://schema.org/SoldOut",
      itemCondition: listing.condition === "new" ? "https://schema.org/NewCondition" : "https://schema.org/UsedCondition",
    },
  };
}
