"use client";

let outlineTick: HTMLAudioElement | null = null;
let stopOutlineSound: (() => void) | undefined;
let clearArrivalTimer: ReturnType<typeof setTimeout> | undefined;
let arrivedElement: HTMLElement | null = null;

function getOutlineTick(): HTMLAudioElement | null {
  if (typeof Audio === "undefined") return null;
  if (!outlineTick) {
    outlineTick = new Audio("/prototype/sounds/retro-scroll-tick.wav");
    outlineTick.preload = "auto";
    outlineTick.volume = 0.7;
  }
  return outlineTick;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false)
  );
}

function findScrollHost(target: HTMLElement): HTMLElement | null {
  let current = target.parentElement;
  while (
    current &&
    current !== document.body &&
    current !== document.documentElement
  ) {
    const { overflowY } = getComputedStyle(current);
    if (
      (overflowY === "auto" || overflowY === "scroll") &&
      current.scrollHeight > current.clientHeight + 1
    ) {
      return current;
    }
    current = current.parentElement;
  }
  return null;
}

function currentScrollPosition(host: HTMLElement | null): number {
  return host ? host.scrollTop : window.scrollY;
}

function computeDestination(
  target: HTMLElement,
  host: HTMLElement | null,
): number {
  const scrollMargin =
    parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
  if (host) {
    const maxScroll = Math.max(0, host.scrollHeight - host.clientHeight);
    const offsetTop =
      host.scrollTop +
      target.getBoundingClientRect().top -
      host.getBoundingClientRect().top -
      scrollMargin;
    return Math.max(0, Math.min(maxScroll, offsetTop));
  }
  const viewport = document.scrollingElement ?? document.documentElement;
  const maxScroll = Math.max(0, viewport.scrollHeight - viewport.clientHeight);
  const offsetTop =
    window.scrollY + target.getBoundingClientRect().top - scrollMargin;
  return Math.max(0, Math.min(maxScroll, offsetTop));
}

function playTick(audio: HTMLAudioElement | null) {
  if (!audio || document.hidden) return;
  try {
    audio.currentTime = 0;
    const result = audio.play();
    if (result && typeof result.catch === "function") {
      result.catch(() => {});
    }
  } catch {
    // Ignore audio playback rejections when browser autoplay blocks playback.
  }
}

function trackOutlineScroll(
  destination: number,
  host: HTMLElement | null,
): (() => void) | undefined {
  const startY = currentScrollPosition(host);
  if (Math.abs(destination - startY) <= 12) return undefined;

  const audio = getOutlineTick();
  const listeners = new AbortController();
  const { signal } = listeners;
  const scrollTarget: EventTarget = host ?? window;
  let previousY = startY;
  let moved = false;
  let nextTickAt = 0;
  let idle = setTimeout(stop, 240);

  function stop() {
    if (signal.aborted) return;
    clearTimeout(idle);
    listeners.abort();
    if (audio) {
      try {
        audio.pause();
      } catch {
        // Ignore pause errors in mocked audio environments.
      }
    }
  }

  audio?.addEventListener(
    "ended",
    () => {
      nextTickAt = performance.now() + 24;
    },
    { signal },
  );

  // Trigger an initial tick during the click user-gesture so subsequent scroll ticks stay unlocked.
  if (audio) {
    nextTickAt = Infinity;
    playTick(audio);
  }

  scrollTarget.addEventListener(
    "scroll",
    () => {
      const y = currentScrollPosition(host);
      const remaining = Math.abs(destination - y);
      if (remaining <= 12) {
        stop();
        return;
      }
      if (y === previousY) return;
      moved = true;
      previousY = y;
      clearTimeout(idle);
      idle = setTimeout(stop, 75);
      if (remaining <= 24 || performance.now() < nextTickAt) return;
      nextTickAt = Infinity;
      playTick(audio);
    },
    { passive: true, signal },
  );

  const endTarget: EventTarget = host ?? document;
  endTarget.addEventListener(
    "scrollend",
    () => {
      if (moved) stop();
    },
    { signal },
  );
  window.addEventListener("wheel", stop, { passive: true, signal });
  window.addEventListener("pointerdown", stop, { passive: true, signal });
  window.addEventListener(
    "keydown",
    (event) => {
      if (
        [
          "ArrowUp",
          "ArrowDown",
          "PageUp",
          "PageDown",
          "Home",
          "End",
          " ",
        ].includes(event.key)
      ) {
        stop();
      }
    },
    { signal },
  );
  window.addEventListener("pagehide", stop, { signal });

  return stop;
}

function animateOutlineArrival(target: HTMLElement, smooth: boolean) {
  if (clearArrivalTimer) {
    clearTimeout(clearArrivalTimer);
    clearArrivalTimer = undefined;
  }
  if (arrivedElement && arrivedElement !== target) {
    delete arrivedElement.dataset.outlineArrived;
  }
  if (!smooth) {
    delete target.dataset.outlineArrived;
    arrivedElement = null;
    return;
  }
  delete target.dataset.outlineArrived;
  // Trigger reflow so clicking the same heading twice replays the arrival animation.
  void target.offsetWidth;
  target.dataset.outlineArrived = "true";
  arrivedElement = target;
  clearArrivalTimer = setTimeout(() => {
    delete target.dataset.outlineArrived;
    if (arrivedElement === target) arrivedElement = null;
    clearArrivalTimer = undefined;
  }, 950);
}

export function stopActiveOutlineScroll() {
  stopOutlineSound?.();
  stopOutlineSound = undefined;
}

export function scrollToOutlineTarget(target: HTMLElement) {
  stopActiveOutlineScroll();
  const smooth = !prefersReducedMotion();
  const host = findScrollHost(target);
  const destination = computeDestination(target, host);
  stopOutlineSound = smooth ? trackOutlineScroll(destination, host) : undefined;
  target.scrollIntoView({
    block: "start",
    behavior: smooth ? "smooth" : "instant",
  });
  animateOutlineArrival(target, smooth);
}
