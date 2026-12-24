import { useState } from "react";
import toast from "react-hot-toast";
import { Bell, ChevronDown, ChevronRight } from "lucide-react";
import { CategoryTree, catName } from "../../api";
import { useLang } from "../../contexts/LanguageContext";
import type { CategoryAlerts } from "../../hooks/useCategoryAlerts";
import { useCategoryTreeState } from "../../hooks/useCategoryTree";
import { apiErrorMessage } from "../../lib/apiError";
import LoadError from "../LoadError";

type Sort = "popular" | "az";

const sorted = (cats: CategoryTree[], sort: Sort, lang: string) =>
  [...cats].sort((a, b) => (sort === "popular" ? b.listing_count - a.listing_count : catName(a, lang).localeCompare(catName(b, lang))));

const descendantIds = (cat: CategoryTree): string[] => cat.children.flatMap((c) => [c.id, ...descendantIds(c)]);

interface NodeProps {
  node: CategoryTree;
  selected: Set<string>;
  onToggle: (node: CategoryTree) => void;
  depth: number;
  sort: Sort;
}

function AlertCategoryNode({ node, selected, onToggle, depth, sort }: NodeProps) {
  const { t, lang } = useLang();
  const [open, setOpen] = useState(false);
  const name = catName(node, lang);
  const checked = selected.has(node.id);
  const Chevron = open ? ChevronDown : ChevronRight;

  return (
    <div style={{ paddingLeft: depth * 20 }}>
      <div className="flex items-center gap-2 py-1.5">
        {node.children.length > 0 ? (
          <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={`${t.subcategories}: ${name}`} className="p-1 -m-1 text-gray-400 hover:text-gray-600 shrink-0">
            <Chevron className="w-3.5 h-3.5" aria-hidden />
          </button>
        ) : (
          <span className="w-3.5 shrink-0" />
        )}
        <label className="flex items-center gap-2 cursor-pointer select-none">
          <input type="checkbox" checked={checked} onChange={() => onToggle(node)} className="w-4 h-4 rounded accent-ocean-600" />
          <span className={`text-sm ${depth === 0 ? "font-semibold text-gray-800" : "text-gray-700"}`}>{name}</span>
          {node.listing_count > 0 && <span className="text-xs text-gray-500">{node.listing_count}</span>}
          {!checked && descendantIds(node).some((id) => selected.has(id)) && (
            <span role="img" aria-label={t.someSubcategories} title={t.someSubcategories} className="w-2 h-2 rounded-full bg-ocean-400 shrink-0" />
          )}
        </label>
      </div>
      {open && sorted(node.children, sort, lang).map((child) => (
        <AlertCategoryNode key={child.id} node={child} selected={selected} onToggle={onToggle} depth={depth + 1} sort={sort} />
      ))}
    </div>
  );
}

/** Choose the categories to get a daily email about. */
export default function AlertsTab({ alerts }: { alerts: CategoryAlerts }) {
  const { t, lang } = useLang();
  const { tree, failed: treeFailed, reload: reloadTree } = useCategoryTreeState();
  const { selected, setSelected, failed, reload, save } = alerts;
  const [sort, setSort] = useState<Sort>("popular");
  const [saving, setSaving] = useState(false);

  if (failed || treeFailed) {
    return <LoadError onRetry={() => { if (failed) reload(); if (treeFailed) reloadTree(); }} />;
  }
  if (!selected || !tree.length) return <p className="py-10 text-center text-gray-400">{t.loading}</p>;

  /** On: only this category. Off: also everything below it. */
  const toggle = (node: CategoryTree) => {
    const next = new Set(selected);
    if (next.delete(node.id)) descendantIds(node).forEach((id) => next.delete(id));
    else next.add(node.id);
    setSelected(next);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await save();
      toast.success(t.alertsSaved);
    } catch (err) {
      toast.error(apiErrorMessage(err, t.alertsSaveFailed));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="card p-4 sm:p-6 max-w-lg">
      <div className="flex items-center justify-between gap-2 mb-1">
        <h2 className="flex items-center gap-2 font-semibold text-gray-900">
          <Bell className="w-5 h-5 text-ocean-500" aria-hidden /> {t.alertsTitle}
        </h2>
        <div className="flex rounded-lg overflow-hidden border border-gray-200 shrink-0">
          {([["popular", t.sortPopular], ["az", "A–Z"]] as const).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setSort(value)}
              aria-pressed={sort === value}
              className={`px-3 py-1.5 text-xs font-medium transition-colors ${sort === value ? "bg-ocean-600 text-white" : "text-gray-500 hover:bg-gray-50"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <p className="text-sm text-gray-500 mb-5">{t.alertsHint}</p>
      <div className="space-y-1 mb-6 max-h-96 overflow-y-auto pr-1">
        {sorted(tree, sort, lang).map((node) => (
          <AlertCategoryNode key={node.id} node={node} selected={selected} onToggle={toggle} depth={0} sort={sort} />
        ))}
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-gray-100 pt-4">
        <div className="flex flex-wrap items-center gap-x-3 text-sm text-gray-500">
          <span>{selected.size === 0 ? t.alertsNoneSelected : t.alertsCount.replace("{n}", String(selected.size))}</span>
          {selected.size > 0 && (
            <button type="button" onClick={() => setSelected(new Set())} className="text-xs hover:text-red-600 transition-colors py-1">{t.alertsClearAll}</button>
          )}
        </div>
        <button type="button" onClick={handleSave} disabled={saving} className="btn-primary gap-2 shrink-0">
          <Bell className="w-4 h-4" aria-hidden /> {saving ? t.saving : t.saveAlerts}
        </button>
      </div>
    </div>
  );
}
