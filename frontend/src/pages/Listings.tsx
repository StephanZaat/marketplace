import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { X, ChevronDown, ChevronUp } from "lucide-react";
import api, { CategoryTree, catName } from "../api";
import CategoryTreeNav from "../components/CategoryTree";
import ListingGrid from "../components/ListingGrid";
import LoadError from "../components/LoadError";
import SEO from "../components/SEO";
import FilterBar from "../components/search/FilterBar";
import { useLang } from "../contexts/LanguageContext";
import { useCategoryTree } from "../hooks/useCategoryTree";
import { useListingFilters } from "../hooks/useListingFilters";
import { PAGE_SIZE, useListingSearch } from "../hooks/useListingSearch";

/** From the top-level category down to the one with this slug. */
function findPath(nodes: CategoryTree[], slug: string): CategoryTree[] {
  for (const node of nodes) {
    if (node.slug === slug) return [node];
    const below = findPath(node.children, slug);
    if (below.length) return [node, ...below];
  }
  return [];
}

function countsOf(nodes: CategoryTree[]): Record<string, number> {
  return Object.assign({}, ...nodes.map((n) => ({ [n.slug]: n.listing_count, ...countsOf(n.children) })));
}

function seoTexts(q: string, category: string) {
  if (q) return { title: `"${q}" for sale in Aruba`, description: `Search results for "${q}" on Marketplace.aw. Find great deals in Aruba.` };
  if (category) return {
    title: `${category} for Sale in Aruba — Second Hand & New`,
    description: `Browse ${category} for sale in Aruba. New and second-hand — no fees, local deals on Marketplace.aw.`,
  };
  return {
    title: "All Listings — Second Hand & New in Aruba",
    description: "Browse everything for sale in Aruba: second-hand and new, from local sellers. No fees.",
  };
}

export default function Listings() {
  const { t, lang } = useLang();
  const filters = useListingFilters();
  const { category, query, countsQuery, goToCategory } = filters;
  const q = filters.get("q");
  const oldAddress = filters.get("category"); // /listings?category=slug, now /c/slug
  const { listings, hasMore, status, loadMore } = useListingSearch(query);
  const tree = useCategoryTree();
  const [searchCounts, setSearchCounts] = useState<Record<string, number> | null>(null);
  const [mobileCatOpen, setMobileCatOpen] = useState(false);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const sidebarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (oldAddress) goToCategory(oldAddress, true);
  }, [oldAddress]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setSearchCounts(null);
    if (!countsQuery) return;
    const controller = new AbortController();
    api.get<Record<string, number>>(`/listings/category-counts?${countsQuery}`, { signal: controller.signal })
      .then((r) => setSearchCounts(r.data), () => {}); // the menu then shows the totals
    return () => controller.abort();
  }, [countsQuery]);

  // Load the next page when the end comes near; not after an error, that waits for a click
  useEffect(() => {
    if (status !== "ready" || !hasMore || !sentinelRef.current) return;
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) loadMore(); }, { rootMargin: "200px" });
    observer.observe(sentinelRef.current);
    return () => observer.disconnect();
  }, [status, hasMore, loadMore]);

  // Bring the chosen category into view in the sidebar
  useEffect(() => {
    if (!category) return;
    sidebarRef.current?.querySelector(`[data-slug="${CSS.escape(category)}"]`)?.scrollIntoView?.({ block: "nearest" });
  }, [category, tree]);

  const path = useMemo(() => findPath(tree, category), [tree, category]);
  const current = path[path.length - 1] as CategoryTree | undefined;
  const categoryName = current && catName(current, lang);
  // Attributes may be defined on a parent, e.g. on "Cars" and not on "Unleaded Cars"
  const attrFields = useMemo(() => [...path].reverse()
    .map((c) => c.attributes.filter((a) => a.type === "select" && a.options?.length))
    .find((fields) => fields.length) ?? [], [path]);

  const loading = status === "loading";
  const count = `${listings.length}${hasMore ? "+" : ""}`;
  const categoryMenu = (onSelect: (slug: string) => void) => (
    <CategoryTreeNav
      nodes={[...tree].sort((a, b) => catName(a, lang).localeCompare(catName(b, lang)))}
      selected={category}
      onSelect={onSelect}
      counts={searchCounts ?? countsOf(tree)}
    />
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5">
      <SEO {...seoTexts(q, categoryName ?? category)} canonical={category ? `/c/${category}` : "/listings"} />

      <div className="mb-4">
        {path.length > 1 && (
          <nav className="flex items-center gap-1.5 text-sm text-gray-400 mb-1">
            <button type="button" onClick={() => goToCategory("")} className="hover:text-ocean-600 transition-colors">{t.allListings}</button>
            {path.slice(0, -1).map((crumb) => (
              <Fragment key={crumb.slug}>
                <span className="text-gray-300">/</span>
                <button type="button" onClick={() => goToCategory(crumb.slug)} className="hover:text-ocean-600 transition-colors">
                  {catName(crumb, lang)}
                </button>
              </Fragment>
            ))}
          </nav>
        )}
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold text-gray-900">{q ? t.resultsFor.replace("{q}", q) : categoryName ?? t.allListings}</h1>
          {q && (
            <button
              type="button"
              onClick={() => filters.set({ q: "" })}
              aria-label={t.clearSearch}
              className="flex items-center gap-1 text-sm text-gray-400 hover:text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-full px-2.5 py-0.5 transition-colors"
            >
              <X className="w-3.5 h-3.5" aria-hidden /> {t.clear}
            </button>
          )}
          {listings.length > 0 && (
            <span className="text-sm text-gray-400">{(listings.length === 1 ? t.items : t.itemsPlural).replace("{n}", count)}</span>
          )}
        </div>
      </div>

      <FilterBar filters={filters} attrFields={attrFields} />

      <div className="md:hidden mb-3">
        <button
          type="button"
          aria-expanded={mobileCatOpen}
          onClick={() => setMobileCatOpen((o) => !o)}
          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl border text-sm font-medium transition-colors ${
            category ? "border-ocean-400 bg-ocean-50 text-ocean-700" : "border-gray-200 bg-white text-gray-700"
          }`}
        >
          <span>{categoryName ?? t.categories}</span>
          {mobileCatOpen ? <ChevronUp className="w-4 h-4" aria-hidden /> : <ChevronDown className="w-4 h-4" aria-hidden />}
        </button>
        {mobileCatOpen && (
          <div className="mt-1 card p-3 max-h-72 overflow-y-auto">
            {categoryMenu((slug) => { goToCategory(slug); setMobileCatOpen(false); })}
          </div>
        )}
      </div>

      <div className="flex gap-4">
        {/* Sticky, scrolls on its own; as wide as the longest category name */}
        <aside className="min-w-[12rem] w-fit max-w-[18rem] shrink-0 hidden md:block">
          <div className="sticky top-20 card p-3 flex flex-col max-h-[calc(100vh-6rem)]">
            <h2 className="font-semibold text-gray-900 text-sm mb-2 shrink-0">{t.categories}</h2>
            <div ref={sidebarRef} className="overflow-y-auto min-h-0 flex-1">{categoryMenu(goToCategory)}</div>
          </div>
        </aside>

        <div className="flex-1 min-w-0">
          {(loading || listings.length > 0) && (
            <ListingGrid listings={listings} placeholders={loading ? (listings.length ? 4 : 8) : 0} atTop />
          )}
          <div ref={sentinelRef} className="h-4" />
          {status === "error" && <LoadError onRetry={loadMore} />}
          {status === "ready" && !hasMore && listings.length >= PAGE_SIZE && (
            <p className="text-center text-sm text-gray-400 py-6">{t.allListingsLoaded}</p>
          )}
          {status === "ready" && listings.length === 0 && (
            <div className="text-center py-20 text-gray-400">
              <p className="text-lg">{t.noListingsFound}</p>
              <p className="text-sm mt-1">{t.tryAdjustingFilters}</p>
              <Link to={`/listings/new${category ? `?category=${category}` : ""}`} className="btn-primary mt-4 inline-flex">{t.postListing2}</Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
