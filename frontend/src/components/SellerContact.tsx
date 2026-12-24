import { Link } from "react-router-dom";
import { Phone } from "lucide-react";
import { User } from "../api";
import { useLang } from "../contexts/LanguageContext";
import WhatsAppIcon from "./WhatsAppIcon";

interface Props {
  seller: Pick<User, "contact_method" | "phone" | "whatsapp">;
  isOwner: boolean;
}

/** Phone and WhatsApp buttons for the numbers a seller chose to make public. */
export default function SellerContact({ seller, isOwner }: Props) {
  const { t } = useLang();
  const methods = (seller.contact_method ?? "").split(",").map((m) => m.trim());
  const phone = methods.includes("phone") ? seller.phone : null;
  const whatsapp = methods.includes("whatsapp") ? seller.whatsapp : null;

  if (!phone && !whatsapp) {
    if (!isOwner) return null;
    return (
      <div className="mt-3 pt-3 border-t border-gray-100 text-xs text-gray-500">
        <p className="mb-1">{t.noPublicNumber}</p>
        <Link to="/settings" className="font-medium text-ocean-600 hover:text-ocean-700">{t.addPublicNumber}</Link>
      </div>
    );
  }

  return (
    <div className="mt-3 pt-3 border-t border-gray-100">
      <p className="text-xs text-gray-500 mb-1.5 font-medium uppercase tracking-wide">{t.contactVia}</p>
      <div className="flex flex-wrap gap-2">
        {whatsapp && (
          <a href={`https://wa.me/${whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-medium bg-green-50 border border-green-200 text-green-700 hover:bg-green-100 transition-colors">
            <WhatsAppIcon />
            WhatsApp
          </a>
        )}
        {phone && (
          <a href={`tel:${phone}`}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-medium bg-gray-100 border border-gray-200 text-gray-700 hover:bg-gray-200 transition-colors">
            <Phone className="w-3.5 h-3.5" />
            {phone}
          </a>
        )}
      </div>
    </div>
  );
}
