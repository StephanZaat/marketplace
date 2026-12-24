const KEY = "viewed_listings";
const MAX = 200;

/** Ads this browser has opened: a second look doesn't count as a view. */
function read(): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(stored) ? stored : [];
  } catch {
    return []; // broken data or blocked storage
  }
}

export function wasViewed(id: string): boolean {
  return read().includes(id);
}

export function markViewed(id: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify([...read().filter((v) => v !== id), id].slice(-MAX)));
  } catch {
    // storage blocked or full: the next look counts again
  }
}
