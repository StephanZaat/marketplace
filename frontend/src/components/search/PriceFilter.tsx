import { useEffect, useState } from "react";
import { useLang } from "../../contexts/LanguageContext";
import type { ListingFilters } from "../../hooks/useListingFilters";

const TYPING_PAUSE_MS = 500;
const MAX_PRICE = 9_999_999;

export default function PriceFilter({ filters }: { filters: ListingFilters }) {
  const { t } = useLang();
  const { get, set } = filters;
  const free = get("free") === "1";
  const tooHigh = !!get("min_price") && !!get("max_price") && Number(get("min_price")) > Number(get("max_price"));

  return (
    <div>
      <label className="flex items-center gap-2 text-sm cursor-pointer mb-3">
        <input
          type="checkbox"
          checked={free}
          onChange={(e) => set(e.target.checked ? { free: "1", min_price: "", max_price: "" } : { free: "" })}
          className="rounded"
        />
        <span className="font-medium text-green-600">{t.freeItemsOnly}</span>
      </label>
      {!free && (
        <div className="flex items-center gap-2">
          <PriceInput label={t.lowestPrice} placeholder={t.min} value={get("min_price")} onChange={(v) => set({ min_price: v }, true)} />
          <span className="text-gray-400 shrink-0">–</span>
          <PriceInput label={t.highestPrice} placeholder={t.max} value={get("max_price")} onChange={(v) => set({ max_price: v }, true)} />
        </div>
      )}
      {tooHigh && <p className="text-xs text-red-500 mt-2">{t.minAboveMax}</p>}
    </div>
  );
}

/** Searches after a pause in typing, not for every digit. */
function PriceInput({ label, placeholder, value, onChange }: {
  label: string; placeholder: string; value: string; onChange: (value: string) => void;
}) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  useEffect(() => {
    if (text === value) return;
    const timer = setTimeout(() => onChange(text), TYPING_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [text]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <input
      type="text"
      inputMode="numeric"
      aria-label={label}
      placeholder={placeholder}
      value={text}
      onChange={(e) => {
        const digits = e.target.value.replace(/\D/g, "");
        setText(digits && String(Math.min(MAX_PRICE, Number(digits))));
      }}
      onBlur={() => text !== value && onChange(text)}
      className="input text-sm w-full min-w-0"
    />
  );
}
