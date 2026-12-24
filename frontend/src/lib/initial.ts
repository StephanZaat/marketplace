/** First letter of a name for people without a photo; "?" when there is no name. */
export function initial(name: string | null | undefined): string {
  return [...(name ?? "").trim()][0]?.toUpperCase() ?? "?";
}
