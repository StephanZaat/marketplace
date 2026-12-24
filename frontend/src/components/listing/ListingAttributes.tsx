import { ListingDetail } from "../../api";
import { useLang } from "../../contexts/LanguageContext";

/** The category's own fields, such as year and mileage. */
export default function ListingAttributes({ listing }: { listing: ListingDetail }) {
  const { t, lang } = useLang();
  const entries = Object.entries(listing.attributes);
  if (entries.length === 0) return null;

  const translate = (key: string, raw: unknown) => {
    const field = listing.category.attributes.find((a) => a.key === key);
    const value = String(raw);
    const label = field?.label ?? key.replace(/_/g, " ");
    if (lang !== "es") return { label, value };
    const option = field?.options?.indexOf(value) ?? -1;
    return { label: field?.label_es || label, value: field?.options_es?.[option] || value };
  };

  return (
    <div className="mt-6">
      <h2 className="font-semibold text-gray-900 mb-3">{t.details}</h2>
      <dl className="grid grid-cols-2 gap-2">
        {entries.map(([key, raw]) => {
          const { label, value } = translate(key, raw);
          return (
            <div key={key} className="bg-gray-50 rounded-lg p-3">
              <dt className="text-xs text-gray-500 capitalize">{label}</dt>
              <dd className="text-sm font-medium text-gray-900 break-words">{value}</dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}
