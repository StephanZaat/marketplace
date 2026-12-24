import type { CategoryTree } from "../api";

// Top-level category → words in a title. English first, then common Spanish ones.
// Plurals are matched by themselves; write everything without accents.
const KEYWORDS: Record<string, string[]> = {
  "cars": ["car", "auto", "vehicle", "sedan", "suv", "truck", "toyota", "honda", "ford", "hyundai", "kia", "nissan", "bmw", "mercedes", "volkswagen", "vw", "audi", "jeep", "pickup", "minivan", "carro", "coche", "camioneta"],
  "car-parts": ["tyre", "tire", "rim", "bumper", "car battery", "car part", "llanta", "goma"],
  "bikes-mopeds": ["bike", "bicycle", "scooter", "moped", "cycling", "e-bike", "ebike", "fatbike", "vespa", "bicicleta"],
  "motorcycles": ["motorcycle", "motorbike", "harley", "yamaha", "kawasaki", "suzuki", "ducati", "ktm", "enduro", "atv", "quad", "motocicleta"],
  "phones": ["phone", "iphone", "samsung galaxy", "android", "smartphone", "oneplus", "huawei", "xiaomi", "oppo", "cellphone", "tablet", "ipad", "smartwatch", "telefono", "celular"],
  "computers": ["laptop", "computer", "pc", "macbook", "desktop", "imac", "chromebook", "notebook", "monitor", "printer", "computadora"],
  "furniture": ["sofa", "couch", "table", "chair", "bed", "wardrobe", "desk", "shelf", "cabinet", "dresser", "bookcase", "mattress", "closet", "armchair", "sectional", "ottoman", "nightstand", "lamp", "carpet", "rug", "curtain", "plate", "cutlery", "pan", "cookware", "mesa", "silla", "cama", "armario", "colchon"],
  "appliances": ["fridge", "refrigerator", "washing machine", "washer", "dryer", "oven", "microwave", "dishwasher", "vacuum", "freezer", "airco", "air conditioner", "ac unit", "fan", "toaster", "coffee maker", "espresso", "blender", "juicer", "nevera", "lavadora", "secadora", "horno"],
  "sport": ["tennis", "golf", "fitness", "gym", "dumbbell", "weights", "treadmill", "yoga", "football", "soccer", "basketball", "baseball", "boxing", "camping", "tent"],
  "watersports-boats": ["boat", "kayak", "surfboard", "paddle", "kite", "kitesurf", "windsurf", "sail", "snorkel", "diving", "jet ski", "catamaran", "fishing", "sup", "wingfoil", "wetsuit", "bote", "lancha"],
  "womens-clothing": ["dress", "blouse", "skirt", "women", "womens", "ladies", "leggings", "heels", "bra", "bikini", "swimsuit", "cardigan", "jumpsuit", "vestido", "falda"],
  "mens-clothing": ["shirt", "pants", "jeans", "mens", "suit", "tie", "shorts", "trunks", "blazer", "chinos", "camisa", "pantalon"],
  "kids-babies": ["kids", "baby", "toddler", "children", "toy", "stroller", "pram", "crib", "playpen", "lego", "doll", "cradle", "baby seat", "car seat", "nappy", "diaper", "bebe", "juguete", "cochecito"],
  "garden": ["garden", "plant", "lawn", "mower", "flower", "bbq", "barbecue", "grill", "hose", "rake", "parasol", "pool", "outdoor furniture", "jardin"],
  "diy": ["drill", "saw", "hammer", "wrench", "screwdriver", "ladder", "grinder", "sander", "compressor", "generator", "welder", "wheelbarrow", "paint", "tool", "taladro", "herramienta"],
  "gaming": ["playstation", "xbox", "nintendo", "console", "ps5", "ps4", "ps3", "wii", "controller", "gaming", "video game"],
  "audio-tv-photo": ["tv", "television", "speaker", "headphone", "camera", "subwoofer", "amplifier", "receiver", "projector", "gopro", "lens", "drone", "televisor", "camara"],
  "books": ["book", "novel", "textbook", "magazine", "comic", "libro"],
  "music": ["guitar", "piano", "keyboard", "drum", "violin", "trumpet", "saxophone", "microphone", "vinyl", "guitarra"],
  "bags-accessories": ["bag", "purse", "wallet", "backpack", "handbag", "luggage", "suitcase", "tote", "briefcase", "watch", "sunglasses", "jewellery", "jewelry", "necklace", "bracelet", "ring", "makeup", "perfume", "bolso", "maleta", "reloj"],
  "antiques-art": ["art", "painting", "sculpture", "antique", "poster", "statue", "cuadro"],
  "hobbies": ["board game", "puzzle", "collectible", "trading card", "pokemon card", "knitting", "dvd"],
  "animals": ["dog", "cat", "pet", "cage", "leash", "aquarium", "fish tank", "bird", "hamster", "rabbit", "puppy", "kitten", "perro", "gato"],
  "real-estate": ["house", "apartment", "studio", "condo", "casa", "apartamento"],
  "business": ["shredder", "whiteboard", "cash register"],
};

const plain = (text: string) => text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** The top-level category that fits a title, going by whole words; the most specific one wins ("car seat" over "car"). */
export function guessCategory(title: string, tree: CategoryTree[]): CategoryTree | null {
  // " persian carpets " : a space on both sides makes every match a whole word
  const words = ` ${plain(title).replace(/[^a-z0-9-]+/g, " ")} `;
  let best: { length: number; category: CategoryTree } | null = null;
  for (const category of tree) {
    for (const keyword of KEYWORDS[category.slug] ?? []) {
      const found = [` ${keyword} `, ` ${keyword}s `, ` ${keyword}es `].some((form) => words.includes(form));
      if (found && keyword.length > (best?.length ?? 0)) best = { length: keyword.length, category };
    }
  }
  return best?.category ?? null;
}

/** Every level down to the first category that matches, or [] when there is none. */
export function findCategoryPath(tree: CategoryTree[], matches: (c: CategoryTree) => boolean): CategoryTree[] {
  for (const category of tree) {
    if (matches(category)) return [category];
    const below = findCategoryPath(category.children, matches);
    if (below.length) return [category, ...below];
  }
  return [];
}
