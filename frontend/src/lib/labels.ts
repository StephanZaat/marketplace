import type { ListingCondition } from "../api";
import type { Translations } from "../i18n/en";

export const CONDITIONS: ListingCondition[] = ["new", "like_new", "good", "fair", "poor"];

export function conditionLabel(t: Translations, condition: string): string {
  const labels: Record<string, string> = {
    new: t.condNew, like_new: t.condLikeNew, good: t.condGood, fair: t.condFair, poor: t.condPoor,
  };
  return labels[condition] ?? condition;
}

/** Languages a seller can say they speak, as stored in `user.languages`. */
export const LANGUAGES = [
  { value: "english", flag: "🇬🇧", label: "langEnglish" },
  { value: "spanish", flag: "🇪🇸", label: "langSpanish" },
  { value: "papiamento", flag: "🇦🇼", label: "langPapiamento" },
  { value: "dutch", flag: "🇳🇱", label: "langDutch" },
] as const;

/** Prices arrive as text ("0.00"). */
export function isFree(price: string | number): boolean {
  return Number(price) === 0;
}
