/** Pure helpers for the reading tracker, kept apart so they can be tested without a browser. */

/**
 * How far down an element the reader has seen, 0 to 100. `top` and `height` come from
 * getBoundingClientRect; the bottom edge of the viewport is the reading line.
 */
export function readDepth(
  top: number,
  height: number,
  viewportHeight: number,
): number {
  if (height <= 0) return 0;
  const seen = (viewportHeight - top) / height;
  return Math.max(0, Math.min(100, Math.floor(seen * 100)));
}

/** Stop counting after this much active time on one page, so a forgotten tab stays quiet. */
export const maxActiveSeconds = 30 * 60;

/**
 * How often an author's open tab asks for fresh counts while it is visible. The backend answers
 * from a 30-second cache, so this rarely reaches the database.
 */
export const authorRefreshSeconds = 60;
