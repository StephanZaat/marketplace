import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ChevronLeft, Printer } from "lucide-react";
import QRCode from "qrcode";
import api, { ListingDetail } from "../api";
import FofotiLogo from "../components/FofotiLogo";
import SEO from "../components/SEO";
import { useCurrency } from "../contexts/CurrencyContext";
import { useLang } from "../contexts/LanguageContext";

// The sheet is 210 x 277 mm: A4 width, and just short enough for Letter, so it
// prints on one page of either. Everything on it is sized in cqw (1% of the
// sheet's width), so the on-screen preview is the printed page scaled down.
const PRINT_CSS = `
  @page { size: portrait; margin: 0; }
  @media print {
    html, body { margin: 0; background: #fff; }
    .qr-sheet { width: 210mm !important; box-shadow: none !important; }
  }
`;

/** Printable page with a large QR code to an ad, e.g. for a car window. */
export default function ListingQrSheet() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t } = useLang();
  const { formatPrice } = useCurrency();
  const [listing, setListing] = useState<ListingDetail | null>(null);
  const [qrSrc, setQrSrc] = useState<string | null>(null);

  useEffect(() => {
    const url = `${window.location.origin}/listings/${id}`;
    Promise.all([
      api.get<ListingDetail>(`/listings/${id}?no_track=true`),
      QRCode.toString(url, { type: "svg", margin: 2, errorCorrectionLevel: "M" }),
    ])
      .then(([res, svg]) => {
        setListing(res.data);
        setQrSrc(`data:image/svg+xml,${encodeURIComponent(svg)}`);
      })
      .catch(() => navigate("/listings", { replace: true }));
  }, [id, navigate]);

  if (!listing || !qrSrc) return null;

  const price = parseFloat(listing.price);

  return (
    <div className="min-h-screen bg-gray-100 print:min-h-0 print:bg-white">
      <SEO title={listing.title} canonical={`/listings/${id}`} />
      <style>{PRINT_CSS}</style>

      <div className="max-w-[210mm] mx-auto flex items-center justify-between gap-3 p-4 print:hidden">
        <Link to={`/listings/${id}`} className="btn-secondary bg-white">
          <ChevronLeft className="w-4 h-4" /> {t.backToAd}
        </Link>
        <button onClick={() => window.print()} className="btn-primary">
          <Printer className="w-4 h-4" /> {t.print}
        </button>
      </div>

      {/* The sheet is always bilingual: whoever walks past is not the seller. */}
      <div className="qr-sheet @container w-full max-w-[210mm] mx-auto bg-white text-black shadow-lg">
        <div className="aspect-[210/277] p-[4.75cqw] flex flex-col items-center justify-between text-center overflow-hidden">
          <h1 className="w-full shrink-0 text-[4.8cqw] leading-tight font-semibold line-clamp-2 break-words">{listing.title}</h1>
          <p className="relative z-10 shrink-0 text-[9cqw] leading-none font-bold">
            {price === 0 ? "Free / Gratis" : formatPrice(price)}
          </p>
          <img src={qrSrc} alt="QR code" className="w-full min-h-0 flex-initial object-contain" />
          <p className="shrink-0 flex flex-col text-[5cqw] leading-[1.15] font-bold whitespace-nowrap">
            <span lang="en">Scan for info</span>
            <span lang="es">Escanea para más info</span>
          </p>
          <p className="shrink-0 flex items-center gap-[1.5cqw] text-[3cqw] leading-none">
            <FofotiLogo className="w-[4.5cqw] h-[3cqw]" /> marketplace.aw
          </p>
        </div>
      </div>
    </div>
  );
}
