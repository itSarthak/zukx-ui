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

/** Largest active time one ping may carry. The backend rejects more. */
export const maxPingSeconds = 60;
/**
 * Seconds of active reading before the first ping. It is short so that a visit worth recording
 * exists early, and because the backend caps a visitor's first ping at 15 seconds.
 */
export const firstPingSeconds = 10;
/** Seconds of active reading between later pings. Leaving or hiding the tab sends the rest. */
export const pingEverySeconds = 30;
/** After this much active time the page backs off to the slower rate below. */
export const backOffAfterSeconds = 5 * 60;
/** Seconds between pings once backed off. A tab left open for a long time stays quiet. */
export const slowPingEverySeconds = 60;
/** Stop counting after this much active time on one page, so a forgotten tab stays quiet. */
export const maxActiveSeconds = 30 * 60;

/**
 * How often an author's open tab asks for fresh counts while it is visible. The backend answers
 * from a 30-second cache, so this rarely reaches the database.
 */
export const authorRefreshSeconds = 60;
