import { ReactNode } from "react";
import { useCurrency } from "../../contexts/CurrencyContext";
import { useLang } from "../../contexts/LanguageContext";

const AWG_PER_USD = 1.77;

interface Props {
  /** In florins; null when nothing is filled in, which is not the same as 0. */
  value: number | null;
  onChange: (awg: number | null) => void;
  free: boolean;
  error?: string;
  /** The Free and Negotiable boxes */
  children: ReactNode;
}

/** The price, typed in florins or dollars. */
export default function PriceField({ value, onChange, free, error, children }: Props) {
  const { t } = useLang();
  const { currency, setCurrency } = useCurrency();
  const usd = currency === "USD";

  const handleChange = (text: string) => {
    const typed = parseFloat(text);
    onChange(Number.isNaN(typed) ? null : usd ? Math.round(typed * AWG_PER_USD) : typed);
  };

  return (
    <div id="field-price">
      <label htmlFor="ad-price" className="block text-sm font-medium text-gray-700 mb-2">
        {t.fieldPrice.replace("AWG", currency)} *
      </label>
      <div className="flex flex-wrap items-center gap-4">
        {!free && (
          <div className="flex items-center gap-2">
            <div className="relative w-40">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 font-medium">{usd ? "$" : "ƒ"}</span>
              <input
                id="ad-price"
                type="number"
                step="1"
                min="0"
                inputMode="numeric"
                onKeyDown={(e) => { if (["e", "E", "+", "-", "."].includes(e.key)) e.preventDefault(); }}
                value={value === null ? "" : usd ? Math.round(value / AWG_PER_USD) : value}
                onChange={(e) => handleChange(e.target.value)}
                aria-invalid={!!error}
                aria-describedby={error ? "ad-price-error" : undefined}
                className="input pl-7 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                placeholder="0"
              />
            </div>
            <button
              type="button"
              onClick={() => setCurrency(usd ? "AWG" : "USD")}
              className="px-2.5 py-1 text-xs font-semibold text-gray-500 hover:text-ocean-600 hover:bg-ocean-50 rounded-full border border-gray-200 hover:border-ocean-200 transition-colors"
              title={usd ? t.switchToAwg : t.switchToUsd}
              aria-label={usd ? t.switchToAwg : t.switchToUsd}
            >
              {usd ? "ƒ AWG" : "$ USD"}
            </button>
          </div>
        )}
        {children}
      </div>
      {error && <p id="ad-price-error" className="text-red-600 text-xs mt-1">{error}</p>}
      {usd && !free && !!value && <p className="text-xs text-gray-500 mt-1">≈ ƒ{value.toLocaleString("en-AW")} AWG</p>}
    </div>
  );
}
