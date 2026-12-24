import { ReactNode, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, SlidersHorizontal, X } from "lucide-react";
import type { CategoryAttrField } from "../../api";
import { useLang } from "../../contexts/LanguageContext";
import type { ListingFilters } from "../../hooks/useListingFilters";
import { ARUBA_AREAS } from "../../lib/arubaAreas";
import { CONDITIONS, conditionLabel } from "../../lib/labels";
import Modal from "../Modal";
import PriceFilter from "./PriceFilter";

interface Choice {
  key: string;
  label: string;
  any: string;
  options: { value: string; label: string }[];
}

const on = "border-ocean-400 bg-ocean-50 text-ocean-700";
const off = "border-gray-200 bg-white text-gray-600 hover:border-gray-300";

/** Sort buttons and filters: dropdowns next to each other, or one dialog on a phone. */
export default function FilterBar({ filters, attrFields }: { filters: ListingFilters; attrFields: CategoryAttrField[] }) {
  const { t, lang } = useLang();
  const { get, set, sortBy, sortDir, activeCount, clear } = filters;
  const [openFilter, setOpenFilter] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const close = () => setOpenFilter(null);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openFilter) return;
    const outside = (e: MouseEvent) => { if (!barRef.current?.contains(e.target as Node)) close(); };
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("mousedown", outside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("mousedown", outside); document.removeEventListener("keydown", escape); };
  }, [openFilter]);

  const sorts = [
    { key: "date", label: t.sortDate, first: "desc" },
    { key: "price", label: t.sortPrice, first: "asc" },
    { key: "views", label: t.sortPopular, first: "desc" },
  ];
  const choices: Choice[] = [
    { key: "location", label: t.filterLocation, any: t.anyLocation, options: ARUBA_AREAS.map((a) => ({ value: a, label: a })) },
    { key: "condition", label: t.filterCondition, any: t.anyCondition, options: CONDITIONS.map((c) => ({ value: c, label: conditionLabel(t, c) })) },
    ...attrFields.map((field) => {
      const label = (lang === "es" && field.label_es) || field.label;
      return {
        key: `attr_${field.key}`, label, any: t.anyOf.replace("{name}", label.toLowerCase()),
        options: (field.options ?? []).map((value, i) => ({ value, label: (lang === "es" && field.options_es?.[i]) || value })),
      };
    }),
  ];

  const [min, max] = [get("min_price"), get("max_price")];
  const priceLabel = get("free") ? t.free : min || max ? `ƒ${min || "0"} – ${max ? `ƒ${max}` : "∞"}` : t.filterPrice;
  const toggle = (key: string) => setOpenFilter(openFilter === key ? null : key);

  const chosenLabel = ({ key, label, options }: Choice) => {
    const chosen = options.find((o) => o.value === get(key));
    if (!chosen) return label;
    return key.startsWith("attr_") ? `${label}: ${chosen.label}` : chosen.label;
  };

  return (
    <div className="flex flex-wrap items-center gap-2 mb-5 p-3 bg-white rounded-xl border border-gray-100 shadow-sm">
      <div className="flex items-center gap-1 shrink-0">
        <span className="text-xs text-gray-400 font-medium mr-1 hidden sm:inline">{t.sortLabel}</span>
        {sorts.map(({ key, label, first }) => {
          const active = sortBy === key;
          const Dir = active && sortDir === "asc" ? ArrowUp : ArrowDown;
          return (
            <button
              key={key}
              type="button"
              aria-pressed={active}
              onClick={() => set({ sort: `${key}-${active ? (sortDir === "asc" ? "desc" : "asc") : first}` })}
              className={`flex items-center gap-1 text-sm px-2.5 py-1.5 rounded-lg border transition-colors ${active ? `${on} font-medium` : off}`}
            >
              {label}
              <Dir className={`w-3.5 h-3.5 ${active ? "" : "text-gray-300"}`} aria-hidden />
            </button>
          );
        })}
      </div>

      <div className="hidden sm:block w-px h-6 bg-gray-200 shrink-0" />

      <button
        type="button"
        onClick={() => setSheetOpen(true)}
        className={`sm:hidden flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg border transition-colors ${activeCount ? on : off}`}
      >
        <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden />
        {t.filters}
        {activeCount > 0 && (
          <span className="ml-0.5 flex items-center justify-center w-4 h-4 rounded-full bg-ocean-500 text-white text-[10px] font-bold leading-none">
            {activeCount}
          </span>
        )}
      </button>

      <div ref={barRef} className="hidden sm:flex items-center gap-2 flex-wrap flex-1">
        <span className="text-xs text-gray-400 font-medium mr-1 shrink-0">{t.filterLabel}</span>
        {choices.map((choice) => (
          <Dropdown key={choice.key} label={chosenLabel(choice)} active={!!get(choice.key)} open={openFilter === choice.key} onToggle={() => toggle(choice.key)}>
            <div className="w-44 py-1 max-h-60 overflow-y-auto">
              {[{ value: "", label: choice.any }, ...choice.options].map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  className={`w-full text-left px-3 py-1.5 text-sm hover:bg-ocean-50 hover:text-ocean-700 ${
                    !value ? "text-gray-500" : get(choice.key) === value ? "bg-ocean-50 text-ocean-700 font-medium" : "text-gray-700"
                  }`}
                  onClick={() => { set({ [choice.key]: value }); close(); }}
                >
                  {label}
                </button>
              ))}
            </div>
          </Dropdown>
        ))}
        <Dropdown label={priceLabel} active={!!(min || max || get("free"))} open={openFilter === "price"} onToggle={() => toggle("price")}>
          <div className="w-56 p-3"><PriceFilter filters={filters} /></div>
        </Dropdown>
        {activeCount > 0 && (
          <button type="button" onClick={clear} className="flex items-center gap-1 text-sm text-ocean-600 hover:text-ocean-800 ml-auto">
            <X className="w-3.5 h-3.5" aria-hidden /> {t.clearFilters}
          </button>
        )}
      </div>

      {sheetOpen && (
        <Modal title={t.filters} onClose={() => setSheetOpen(false)}>
          <div className="space-y-4">
            {choices.map(({ key, label, any, options }) => (
              <label key={key} className="block">
                <span className="block text-sm font-medium text-gray-700 mb-1">{label}</span>
                <select value={get(key)} onChange={(e) => set({ [key]: e.target.value })} className="input text-sm">
                  <option value="">{any}</option>
                  {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </label>
            ))}
            <div>
              <p className="text-sm font-medium text-gray-700 mb-1">{t.filterPrice}</p>
              <PriceFilter filters={filters} />
            </div>
          </div>
          <div className="mt-6 flex gap-3">
            {activeCount > 0 && (
              <button type="button" onClick={() => { clear(); setSheetOpen(false); }} className="flex-1 btn-secondary text-sm">{t.clearFilters}</button>
            )}
            <button type="button" onClick={() => setSheetOpen(false)} className="flex-1 btn-primary text-sm">{t.showResults}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Dropdown({ label, active, open, onToggle, children }: {
  label: string; active: boolean; open: boolean; onToggle: () => void; children: ReactNode;
}) {
  return (
    <div className="relative">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className={`flex items-center gap-1.5 text-sm px-2 py-1 rounded-lg border transition-colors ${active ? on : off}`}
      >
        {label}
        <ChevronDown className="w-3.5 h-3.5" aria-hidden />
      </button>
      {open && (
        <div className="absolute top-full left-0 mt-1 z-30 bg-white border border-gray-200 rounded-xl shadow-lg overflow-hidden">{children}</div>
      )}
    </div>
  );
}
