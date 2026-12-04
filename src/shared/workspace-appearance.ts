"use client";

import { useSyncExternalStore } from "react";
import { flushSync } from "react-dom";

const defaults = {
  theme: "light",
  palette: "mono",
  width: "standard",
  pattern: "dots",
  spacing: "regular",
  contrast: "normal",
};

type Appearance = typeof defaults;
const choices: Record<keyof Appearance, readonly string[]> = {
  theme: ["light", "dark"],
  palette: ["green", "mono", "blue"],
  width: ["standard", "wide"],
  pattern: ["dots", "grid", "plain"],
  spacing: ["compact", "regular", "spacious"],
  contrast: ["subtle", "normal", "strong"],
};
const storageKey = "zukx.workspace.appearance";
const darkMediaQuery = "(prefers-color-scheme: dark)";
const listeners = new Set<() => void>();
let cachedValue: string | null | undefined = undefined;
let cachedSystemTheme: "light" | "dark" | null = null;
let storedOverrides: Partial<Appearance> = {};
let appearance: Appearance = defaults;

export function getSystemTheme(): "light" | "dark" {
  if (
    typeof window === "undefined" ||
    typeof window.matchMedia !== "function"
  ) {
    return "light";
  }
  return window.matchMedia(darkMediaQuery).matches ? "dark" : "light";
}

export function subscribeSystemTheme(listener: () => void): () => void {
  if (
    typeof window === "undefined" ||
    typeof window.matchMedia !== "function"
  ) {
    return () => {};
  }
  const media = window.matchMedia(darkMediaQuery);
  if (typeof media.addEventListener === "function") {
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }
  media.addListener?.(listener);
  return () => media.removeListener?.(listener);
}

function snapshot() {
  const systemTheme = getSystemTheme();
  try {
    const stored = window.localStorage.getItem(storageKey);
    if (stored === cachedValue && systemTheme === cachedSystemTheme) {
      return appearance;
    }
    let data: Partial<Appearance> | null;
    try {
      data = JSON.parse(stored ?? "null");
    } catch {
      data = null;
    }
    const overrides: Partial<Appearance> = {};
    for (const key of Object.keys(choices) as (keyof Appearance)[]) {
      const value = data?.[key];
      if (value && choices[key].includes(value)) overrides[key] = value;
    }
    storedOverrides = overrides;
    appearance = { ...defaults, theme: systemTheme, ...overrides };
    cachedValue = stored;
    cachedSystemTheme = systemTheme;
  } catch {
    // Keep the in-memory preferences available when storage is disabled.
    if (systemTheme !== cachedSystemTheme && !storedOverrides.theme) {
      appearance = { ...appearance, theme: systemTheme };
      cachedSystemTheme = systemTheme;
    }
  }
  return appearance;
}

function subscribe(listener: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key === storageKey || event.key === null) listener();
  }
  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  const unsubscribeSystem = subscribeSystemTheme(listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
    unsubscribeSystem();
  };
}

export function setWorkspaceAppearance(key: keyof Appearance, value: string) {
  const current = snapshot();
  if (current[key] === value || !choices[key].includes(value)) return;
  storedOverrides = { ...storedOverrides, [key]: value };
  appearance = { ...current, [key]: value };
  try {
    const serialized = JSON.stringify(storedOverrides);
    window.localStorage.setItem(storageKey, serialized);
    cachedValue = serialized;
    cachedSystemTheme = getSystemTheme();
  } catch {
    // Other workspace screens can still read the in-memory preferences.
  }
  for (const listener of listeners) listener();
}

export function useWorkspaceAppearance() {
  return useSyncExternalStore(subscribe, snapshot, () => defaults);
}

export function revealTheme(
  trigger: HTMLElement | null | undefined,
  apply: () => void,
) {
  if (typeof document === "undefined" || typeof window === "undefined") {
    apply();
    return;
  }
  const doc = document as Document & {
    startViewTransition?: (update: () => void) => { ready: Promise<void> };
  };
  const reduced =
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  if (!doc.startViewTransition || reduced || !trigger) {
    apply();
    return;
  }
  const { x, y, width, height } = trigger.getBoundingClientRect();
  const cx = x + width / 2;
  const cy = y + height / 2;
  const radius = Math.hypot(
    Math.max(cx, window.innerWidth - cx),
    Math.max(cy, window.innerHeight - cy),
  );
  const view = doc.startViewTransition(() => {
    flushSync(apply);
  });
  view.ready
    .then(() => {
      document.documentElement.animate?.(
        {
          clipPath: [
            `circle(0px at ${cx}px ${cy}px)`,
            `circle(${radius}px at ${cx}px ${cy}px)`,
          ],
        },
        {
          duration: 290,
          easing: "ease-out",
          pseudoElement: "::view-transition-new(root)",
        },
      );
    })
    .catch(() => {});
}
