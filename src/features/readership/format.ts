/** "1,248" for the author's own numbers, where precision is the point. */
export function exactCount(value: number): string {
  return new Intl.NumberFormat("en-US").format(value);
}

/** "1.2K views" in the article's meta line, where a rounded figure reads better. */
export function viewsLabel(value: number): string {
  const short =
    value < 1000
      ? String(value)
      : new Intl.NumberFormat("en-US", {
          notation: "compact",
          maximumFractionDigits: 1,
        }).format(value);
  return `${short} ${value === 1 ? "view" : "views"}`;
}
