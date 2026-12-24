import type { Listing } from "../api";
import ListingCard from "./ListingCard";

interface Props {
  listings: Listing[];
  /** Grey cards to show after the ads while more are loading */
  placeholders?: number;
  /** The grid is at the top of the page: load the first row of photos right away */
  atTop?: boolean;
}

export default function ListingGrid({ listings, placeholders = 0, atTop = false }: Props) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
      {listings.map((l, i) => <ListingCard key={l.id} listing={l} eager={atTop && i < 4} />)}
      {Array.from({ length: placeholders }, (_, i) => (
        <div key={`placeholder-${i}`} aria-hidden className="card overflow-hidden animate-pulse">
          <div className="aspect-[4/3] bg-gray-200" />
          <div className="p-3 space-y-2">
            <div className="h-4 bg-gray-200 rounded" />
            <div className="h-3 bg-gray-100 rounded w-2/3" />
          </div>
        </div>
      ))}
    </div>
  );
}
