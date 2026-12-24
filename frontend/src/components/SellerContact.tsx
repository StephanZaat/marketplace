import React from "react";
import { Link } from "react-router-dom";
import { Phone } from "lucide-react";
import { User } from "../api";
import { useLang } from "../contexts/LanguageContext";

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
            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor">
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/>
              <path d="M12 0C5.373 0 0 5.373 0 12c0 2.127.558 4.126 1.533 5.859L.057 23.571a.75.75 0 00.943.878l5.919-1.953A11.946 11.946 0 0012 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 22c-1.853 0-3.614-.498-5.13-1.373l-.368-.217-3.814 1.259 1.198-3.698-.237-.381A9.943 9.943 0 012 12C2 6.477 6.477 2 12 2s10 4.477 10 10-4.477 10-10 10z"/>
            </svg>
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
