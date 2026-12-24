import { Fragment } from "react";
import { Lang, useLang } from "../../contexts/LanguageContext";
import { LANGUAGES } from "../../lib/labels";
import Hint from "../Hint";

// The spoken languages the site itself is available in
const SITE_LANGUAGE: Record<string, Lang | undefined> = { english: "en", spanish: "es" };

interface Props {
  spoken: string[];
  site: Lang;
  onChange: (spoken: string[], site: Lang) => void;
}

/** Languages someone speaks (at least one) and the one the site is shown in, which is one of those. */
export default function LanguagePicker({ spoken, site, onChange }: Props) {
  const { t } = useLang();

  const toggle = (value: string, on: boolean) => {
    const next = on ? [...spoken, value] : spoken.filter((l) => l !== value);
    if (!next.length) return;
    // No longer speaks the site language: use another one they do speak
    const lost = !on && SITE_LANGUAGE[value] === site;
    onChange(next, lost ? next.map((l) => SITE_LANGUAGE[l]).find(Boolean) ?? "en" : site);
  };

  const header = "flex items-center gap-1 text-xs font-medium text-gray-500 uppercase tracking-wide";
  return (
    <fieldset>
      <legend className="text-sm font-medium text-gray-700 mb-3">{t.languagesSpoken}</legend>
      <div className="relative grid justify-start grid-cols-[auto_auto] gap-x-6 gap-y-2 items-center">
        <span className={header}>{t.spokenHeader} <Hint about={t.spokenHeader}>{t.spokenTooltip}</Hint></span>
        <span className={`${header} justify-center`}>{t.siteHeader} <Hint about={t.siteHeader}>{t.siteTooltip}</Hint></span>
        {LANGUAGES.map(({ value, label }) => {
          const code = SITE_LANGUAGE[value];
          return (
            <Fragment key={value}>
              <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer select-none">
                <input type="checkbox" checked={spoken.includes(value)} onChange={(e) => toggle(value, e.target.checked)} className="rounded" />
                {t[label]}
              </label>
              <div className="flex justify-center">
                {code && (
                  <input
                    type="radio"
                    name="preferred_language"
                    aria-label={`${t.siteHeader}: ${t[label]}`}
                    checked={site === code}
                    onChange={() => onChange(spoken.includes(value) ? spoken : [...spoken, value], code)}
                    className="accent-ocean-600"
                  />
                )}
              </div>
            </Fragment>
          );
        })}
      </div>
    </fieldset>
  );
}
