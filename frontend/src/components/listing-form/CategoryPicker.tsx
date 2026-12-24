import { useMemo, useState } from "react";
import { ArrowUpDown, ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { CategoryTree, catName } from "../../api";
import { useLang } from "../../contexts/LanguageContext";
import CatIcon from "../CatIcon";

interface Props {
  tree: CategoryTree[];
  /** The levels chosen so far; finished when the last one has no children. */
  path: CategoryTree[];
  onChange: (path: CategoryTree[]) => void;
}

const contains = (cat: CategoryTree, q: string, lang: string): boolean =>
  catName(cat, lang).toLowerCase().includes(q) || cat.children.some((c) => contains(c, q, lang));

/** Choose a category level by level. */
export default function CategoryPicker({ tree, path, onChange }: Props) {
  // A finished choice shows its siblings, with the choice marked
  const last = path[path.length - 1];
  const open = last && last.children.length === 0 ? path.slice(0, -1) : path;
  const chosenId = last && last.children.length === 0 ? last.id : null;

  return (
    <div className="border border-gray-200 rounded-xl overflow-hidden">
      {open.length === 0 ? (
        <TopLevel tree={tree} chosenId={chosenId} onPick={(cat) => onChange([cat])} />
      ) : (
        <SubLevel open={open} chosenId={chosenId} onChange={onChange} />
      )}
    </div>
  );
}

function TopLevel({ tree, chosenId, onPick }: { tree: CategoryTree[]; chosenId: string | null; onPick: (cat: CategoryTree) => void }) {
  const { t, lang } = useLang();
  const [search, setSearch] = useState("");
  const [sortAZ, setSortAZ] = useState(false);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tree
      .filter((c) => !q || contains(c, q, lang))
      .sort((a, b) => (sortAZ ? catName(a, lang).localeCompare(catName(b, lang)) : b.listing_count - a.listing_count));
  }, [tree, search, sortAZ, lang]);

  return (
    <>
      <div className="flex items-center gap-2 px-3 py-2 border-b border-gray-100 bg-gray-50">
        <Search className="w-4 h-4 text-gray-400 shrink-0" aria-hidden />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} // searching must not post the ad
          placeholder={t.searchCategories}
          aria-label={t.searchCategories}
          className="flex-1 min-w-0 bg-transparent text-sm outline-none text-gray-700 placeholder-gray-400"
        />
        {search && (
          <button type="button" onClick={() => setSearch("")} aria-label={t.clearSearch} className="text-gray-400 hover:text-gray-600">
            <X className="w-3.5 h-3.5" aria-hidden />
          </button>
        )}
        <button
          type="button"
          onClick={() => setSortAZ((v) => !v)}
          title={sortAZ ? t.sortAZTitle : t.sortPopularTitle}
          className={`flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border transition-colors shrink-0 ${
            sortAZ ? "border-ocean-400 text-ocean-600 bg-ocean-50" : "border-gray-300 text-gray-500 hover:border-ocean-300 hover:text-ocean-600"
          }`}
        >
          <ArrowUpDown className="w-3 h-3" aria-hidden />
          {sortAZ ? "A–Z" : t.sortPopular}
        </button>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-px bg-gray-100 max-h-72 overflow-y-auto">
        {shown.map((cat) => (
          <Option key={cat.id} cat={cat} chosen={cat.id === chosenId} withIcon onPick={() => onPick(cat)} />
        ))}
      </div>
    </>
  );
}

function SubLevel({ open, chosenId, onChange }: { open: CategoryTree[]; chosenId: string | null; onChange: (path: CategoryTree[]) => void }) {
  const { lang } = useLang();
  const children = [...open[open.length - 1].children].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  return (
    <>
      <div className="flex border-b border-gray-200">
        {open.map((cat, level) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => onChange(open.slice(0, level))}
            className="last:flex-1 flex items-center gap-2 px-3 py-3 bg-gray-50 hover:bg-gray-100 text-sm text-left transition-colors border-r last:border-r-0 border-gray-200"
          >
            <ChevronLeft className="w-4 h-4 text-gray-500 shrink-0" aria-hidden />
            {level === 0 && <CatIcon name={cat.icon} className="w-4 h-4 text-ocean-600 shrink-0" />}
            <span className="font-semibold text-gray-800">{catName(cat, lang)}</span>
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-px bg-gray-100">
        {children.map((cat) => (
          <Option key={cat.id} cat={cat} chosen={cat.id === chosenId} onPick={() => onChange([...open, cat])} />
        ))}
      </div>
    </>
  );
}

function Option({ cat, chosen, withIcon, onPick }: { cat: CategoryTree; chosen: boolean; withIcon?: boolean; onPick: () => void }) {
  const { lang } = useLang();
  return (
    <button
      type="button"
      onClick={onPick}
      aria-pressed={chosen}
      className={`p-3 flex items-center gap-2 text-left text-sm transition-colors hover:bg-ocean-50 hover:text-ocean-700 ${
        chosen ? "bg-ocean-50 text-ocean-700 font-semibold ring-inset ring-2 ring-ocean-400" : "bg-white text-gray-700"
      }`}
    >
      {withIcon && <CatIcon name={cat.icon} className="w-4 h-4 text-ocean-600 shrink-0" />}
      <span className="flex-1 leading-tight">{catName(cat, lang)}</span>
      {cat.children.length > 0 && <ChevronRight className="w-3.5 h-3.5 text-gray-300 shrink-0" aria-hidden />}
    </button>
  );
}
