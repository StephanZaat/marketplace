import { describe, expect, it } from "vitest";
import { CategoryTree } from "../api";
import { findCategoryPath, guessCategory } from "../lib/guessCategory";

// Top-level slugs of the real category tree
const SLUGS = ["antiques-art", "audio-tv-photo", "car-accessories", "cars", "car-parts", "books", "computers", "animals", "diy",
  "appliances", "bikes-mopeds", "gaming", "bags-accessories", "hobbies", "furniture", "real-estate", "kids-babies",
  "womens-clothing", "mens-clothing", "motorcycles", "music", "sport", "phones", "tickets", "garden", "jobs", "holidays",
  "watersports-boats", "business", "services", "other"];
const cat = (slug: string, children: CategoryTree[] = []) =>
  ({ id: `id-${slug}`, slug, name: slug, icon: null, children, attributes: [], listing_count: 0 }) as unknown as CategoryTree;
const tree = SLUGS.map((s) => cat(s, s === "phones" ? [cat("mobile-phones"), cat("tablets")] : []));

describe("guessCategory", () => {
  it.each([
    ["iPhone 14", "phones"], ["Samsung tablet", "phones"], ["Toyota Yaris 2015", "cars"], ["Two chairs", "furniture"],
    ["Persian carpet", "furniture"], ["Car seat for baby", "kids-babies"], ["Makita drill", "diy"], ["Dog cage", "animals"],
    ["Bicicleta de montaña", "bikes-mopeds"], ["Sofá de cuero", "furniture"], ["Lavadora LG", "appliances"],
  ])("%s goes in %s", (title, slug) => {
    expect(guessCategory(title, tree)?.slug).toBe(slug);
  });

  it.each(["Silk scarf", "Cardboard boxes", "Catalogue", ""])("doesn't guess from a part of a word: %s", (title) => {
    expect(guessCategory(title, tree)).toBeNull();
  });
});

describe("findCategoryPath", () => {
  it("gives every level down to the category", () => {
    expect(findCategoryPath(tree, (c) => c.slug === "tablets").map((c) => c.slug)).toEqual(["phones", "tablets"]);
    expect(findCategoryPath(tree, (c) => c.slug === "gone")).toEqual([]);
  });
});
