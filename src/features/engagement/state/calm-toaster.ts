/**
 * Keeps live toasts calm for someone who is writing. Toasts are only ever a heads-up; the inbox and
 * the bell badge are the exact record, so it is fine to hold, merge or drop them here.
 *
 * - at most one toast per `minGapMs`; anything arriving sooner is merged into the next one;
 * - nothing appears while the author is typing; a held toast waits for `idleMs` without a key;
 * - at most `perMinute` toasts in any rolling minute, after which extras are dropped.
 */
export type CalmToasterOptions = {
  show: (message: string) => void;
  now?: () => number;
  setTimer?: (run: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
  minGapMs?: number;
  idleMs?: number;
  perMinute?: number;
};

export type CalmToaster = {
  /** Queue a heads-up. {@code weight} is how many events it stands for (a like count). */
  push: (message: string, weight?: number) => void;
  /** Call on every keystroke in the page. */
  typing: () => void;
  stop: () => void;
};

export function createCalmToaster(options: CalmToasterOptions): CalmToaster {
  const now = options.now ?? Date.now;
  const setTimer =
    options.setTimer ?? ((run: () => void, ms: number) => setTimeout(run, ms));
  const clearTimer =
    options.clearTimer ??
    ((handle: unknown) =>
      clearTimeout(handle as ReturnType<typeof setTimeout>));
  const minGap = options.minGapMs ?? 5_000;
  const idle = options.idleMs ?? 3_000;
  const perMinute = options.perMinute ?? 3;

  const queue: { message: string; weight: number }[] = [];
  const shown: number[] = [];
  let lastShown = -Infinity;
  let lastKey = -Infinity;
  let timer: unknown = null;
  let stopped = false;

  function flush() {
    timer = null;
    if (stopped || queue.length === 0) return;
    const at = now();
    const wait = Math.max(lastShown + minGap, lastKey + idle) - at;
    if (wait > 0) {
      timer = setTimer(flush, wait);
      return;
    }
    while (shown.length && at - shown[0] >= 60_000) shown.shift();
    const total = queue.reduce((sum, entry) => sum + entry.weight, 0);
    const message =
      queue.length === 1
        ? queue[0].message
        : `${total} new updates on your articles`;
    queue.length = 0;
    if (shown.length >= perMinute) return;
    shown.push(at);
    lastShown = at;
    options.show(message);
  }

  return {
    push(message, weight = 1) {
      if (stopped) return;
      queue.push({ message, weight });
      if (timer === null) flush();
    },
    typing() {
      lastKey = now();
    },
    stop() {
      stopped = true;
      queue.length = 0;
      if (timer !== null) clearTimer(timer);
      timer = null;
    },
  };
}
