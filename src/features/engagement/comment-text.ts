/** Comment length rules. The server counts Unicode code points (research D-07). */
export const COMMENT_LIMIT = 5000;

export function countCodePoints(text: string): number {
  let count = 0;
  for (const unused of text) {
    void unused;
    count++;
  }
  return count;
}

/** Truncates to at most `limit` code points, never splitting a surrogate pair. */
export function clampToCodePoints(
  text: string,
  limit: number = COMMENT_LIMIT,
): string {
  if (text.length <= limit) return text;
  let kept = 0;
  let end = 0;
  for (const point of text) {
    if (kept === limit) break;
    kept++;
    end += point.length;
  }
  return text.slice(0, end);
}

export function isBlank(text: string): boolean {
  return text.trim().length === 0;
}
