import { CategoryAttrField } from "../../api";
import { useLang } from "../../contexts/LanguageContext";

interface Props {
  fields: CategoryAttrField[];
  values: Record<string, string>;
  onChange: (key: string, value: string) => void;
}

/** The extra fields of a category, such as a car's year. */
export default function AttributeFields({ fields, values, onChange }: Props) {
  const { t, lang } = useLang();
  if (!fields.length) return null;
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
      {fields.map((f) => {
        const id = `attr-${f.key}`;
        const label = (lang === "es" && f.label_es) || f.label;
        const value = values[f.key] ?? "";
        return (
          <div key={f.key}>
            <label htmlFor={id} className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
            {f.type === "select" ? (
              <select id={id} value={value} onChange={(e) => onChange(f.key, e.target.value)} className="input">
                <option value="">{t.selectOption}</option>
                {(f.options ?? []).map((o, i) => (
                  <option key={o} value={o}>{(lang === "es" && f.options_es?.[i]) || o}</option>
                ))}
              </select>
            ) : (
              <input id={id} type="text" maxLength={500} value={value} onChange={(e) => onChange(f.key, e.target.value)} className="input" />
            )}
          </div>
        );
      })}
    </div>
  );
}
