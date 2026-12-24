import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Search, X } from "lucide-react";
import api, { Listing } from "../api";
import { useCurrency } from "../contexts/CurrencyContext";
import { useLang } from "../contexts/LanguageContext";
import { isFree } from "../lib/labels";

interface Props {
  className?: string;
  inputClassName?: string;
  placeholder?: string;
  /** Called after going to a result or the results page, e.g. to close the menu */
  onDone?: () => void;
  /** When true, keeps the input in sync with the URL ?q= param */
  syncUrl?: boolean;
}

const TYPING_PAUSE_MS = 250;

export default function SearchInput({ className = "", inputClassName = "", placeholder, onDone, syncUrl }: Props) {
  const [params] = useSearchParams();
  const urlQ = syncUrl ? (params.get("q") ?? "") : "";
  const [query, setQuery] = useState(urlQ);
  const [typed, setTyped] = useState(""); // only what was typed gets suggestions, not a query from the URL
  const [suggestions, setSuggestions] = useState<Listing[]>([]);
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const { formatPrice } = useCurrency();
  const { t } = useLang();

  useEffect(() => {
    if (syncUrl) setQuery(urlQ);
  }, [urlQ, syncUrl]);

  useEffect(() => {
    const q = typed.trim();
    setOpen(false);
    setSuggestions([]);
    if (q.length < 2) return;
    let outdated = false;
    const timer = setTimeout(() => {
      api.get<Listing[]>("/listings", { params: { q, limit: 6 } }).then(
        (r) => { if (!outdated) { setSuggestions(r.data); setOpen(r.data.length > 0); } },
        () => {} // suggestions are optional
      );
    }, TYPING_PAUSE_MS);
    return () => { outdated = true; clearTimeout(timer); };
  }, [typed]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const go = (to: string) => {
    setTyped("");
    navigate(to);
    onDone?.();
  };

  const submit = () => {
    const q = query.trim();
    if (q) go(`/listings?q=${encodeURIComponent(q)}`);
  };

  return (
    <div ref={wrapperRef} className={`relative ${className}`}>
      <form role="search" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
          <input
            type="text"
            placeholder={placeholder ?? t.searchPlaceholder}
            aria-label={t.searchPlaceholder}
            value={query}
            onChange={(e) => { setQuery(e.target.value); setTyped(e.target.value); }}
            onFocus={() => suggestions.length > 0 && setOpen(true)}
            className={inputClassName}
            autoComplete="off"
          />
          {query && (
            <button
              type="button"
              onClick={() => { setQuery(""); setTyped(""); }}
              aria-label={t.clearSearch}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </form>

      {open && suggestions.length > 0 && (
        <ul className="absolute z-50 left-0 right-0 top-full mt-1.5 bg-white border border-gray-200 rounded-xl shadow-lg overflow-hidden">
          {suggestions.map((l) => (
            <li key={l.id}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()} // prevent blur before click
                onClick={() => { setQuery(l.title); go(`/listings/${l.id}`); }}
                className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-ocean-50 text-left transition-colors"
              >
                {(l.thumbnail ?? l.images?.[0]) ? (
                  <img src={(l.thumbnail ?? l.images[0])!} alt="" className="w-9 h-9 rounded-lg object-cover shrink-0" />
                ) : (
                  <div className="w-9 h-9 rounded-lg bg-gray-100 shrink-0" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-gray-800 truncate">{l.title}</div>
                  <div className="text-xs text-gray-400">{isFree(l.price) ? t.free : formatPrice(parseFloat(l.price))}</div>
                </div>
              </button>
            </li>
          ))}
          <li>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={submit}
              className="w-full px-4 py-2 text-xs text-ocean-600 hover:bg-ocean-50 text-left font-medium border-t border-gray-100 transition-colors"
            >
              {t.seeAllResults.replace("{q}", query.trim())}
            </button>
          </li>
        </ul>
      )}
    </div>
  );
}
