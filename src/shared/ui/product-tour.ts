"use client";

import { driver, type DriveStep, type Driver } from "driver.js";

const TOUR_STORAGE_PREFIX = "zukx.product-tour.v1:";

export type TourSurface = "dashboard" | "canvas";

function storageKey(surface: TourSurface, handle?: string | null) {
  return `${TOUR_STORAGE_PREFIX}${surface}:${handle?.trim().toLowerCase() || "default"}`;
}

export function markProductTourPending(
  handle?: string | null,
  surfaces: readonly TourSurface[] = ["dashboard", "canvas"],
) {
  if (typeof window === "undefined") return;
  try {
    for (const surface of surfaces) {
      window.localStorage.setItem(storageKey(surface, handle), "pending");
    }
  } catch {
    // Ignore storage errors when localStorage is unavailable.
  }
}

export function ensureProductTourPending(
  handle?: string | null,
  surface: TourSurface = "canvas",
) {
  if (typeof window === "undefined") return;
  try {
    const key = storageKey(surface, handle);
    if (window.localStorage.getItem(key) === null) {
      window.localStorage.setItem(key, "pending");
    }
  } catch {
    // Ignore storage errors when localStorage is unavailable.
  }
}

export function markProductTourCompleted(
  handle?: string | null,
  surface: TourSurface = "dashboard",
) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(storageKey(surface, handle), "completed");
  } catch {
    // Ignore storage errors when localStorage is unavailable.
  }
}

export function isProductTourPending(
  handle?: string | null,
  surface: TourSurface = "dashboard",
): boolean {
  if (typeof window === "undefined") return false;
  try {
    return (
      window.localStorage.getItem(storageKey(surface, handle)) === "pending"
    );
  } catch {
    return false;
  }
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false)
  );
}

export function startProductTour(
  steps: DriveStep[],
  options?: { onComplete?: () => void },
): Driver {
  let completed = false;
  const finishOnce = () => {
    if (completed) return;
    completed = true;
    options?.onComplete?.();
  };

  // The overlay is mounted on <body>, so read the tint from the themed page surface.
  const page = document.querySelector("[data-zukx-surface]");
  const tint = page
    ? getComputedStyle(page)
        .getPropertyValue("--zukx-color-backdrop-tint")
        .trim()
    : "";

  const tour = driver({
    steps,
    animate: !prefersReducedMotion(),
    duration: 240,
    overlayColor: tint || "#000",
    overlayOpacity: 0.62,
    stagePadding: 8,
    stageRadius: 10,
    popoverOffset: 12,
    popoverClass: "zukx-driver-popover",
    showProgress: true,
    progressText: "{{current}} of {{total}}",
    showButtons: ["previous", "next", "close"],
    prevBtnText: "Back",
    nextBtnText: "Next",
    doneBtnText: "Finish",
    closeBtnLabel: "Close tour",
    allowClose: true,
    allowKeyboardControl: true,
    skipMissingElement: true,
    onPopoverRender(popover, opts) {
      popover.wrapper.setAttribute("role", "dialog");
      popover.wrapper.setAttribute("aria-modal", "true");
      popover.wrapper.setAttribute(
        "aria-label",
        popover.title.textContent || "Product tour",
      );
      const surface = document.querySelector("[data-zukx-surface]");
      const theme = surface?.getAttribute("data-theme") ?? "light";
      const palette = surface?.getAttribute("data-palette") ?? "mono";
      popover.wrapper.setAttribute("data-theme", theme);
      popover.wrapper.setAttribute("data-palette", palette);

      popover.footerButtons.querySelector(".zukx-driver-skip-btn")?.remove();
      if (!opts.driver.isLastStep()) {
        const skipButton = document.createElement("button");
        skipButton.type = "button";
        skipButton.className = "driver-popover-footer-btn zukx-driver-skip-btn";
        skipButton.textContent = "Skip";
        skipButton.addEventListener("click", () => {
          opts.driver.destroy();
        });
        popover.footerButtons.insertBefore(skipButton, popover.previousButton);
      }
    },
    onDestroyed() {
      finishOnce();
    },
  });

  tour.drive();
  return tour;
}

export const dashboardTourSteps: DriveStep[] = [
  {
    element: '[data-tour="dashboard-create"]',
    popover: {
      title: "Create your first blog",
      description:
        "Click Create blog anytime to start a fresh draft and open ZUKX’s distraction-free Canvas editor.",
      side: "bottom",
      align: "end",
    },
  },
  {
    element: '[data-tour="dashboard-wall-actions"]',
    popover: {
      title: "Preview & share your wall",
      description:
        "Open this menu to preview your author wall, copy your wall link, or visit your public page.",
      side: "bottom",
      align: "end",
    },
  },
  {
    element: '[data-tour="dashboard-handle"]',
    popover: {
      title: "Copy your wall address",
      description:
        "Click your @handle anytime to copy your public wall URL straight to your clipboard.",
      side: "bottom",
      align: "start",
    },
  },
  {
    element: '[data-tour="header-settings"]',
    popover: {
      title: "Workspace & profile settings",
      description:
        "Customize light or dark mode, color themes, your bio and images, or toggle a private account.",
      side: "bottom",
      align: "end",
    },
  },
  {
    element: '[data-tour="header-notifications"]',
    popover: {
      title: "Notifications & reader inbox",
      description:
        "Check comments and replies on your work, or open Settings anytime to manage bookmarks and replay this tour.",
      side: "bottom",
      align: "end",
    },
  },
];

export const canvasTourSteps: DriveStep[] = [
  {
    element: '[data-tour="canvas-writing"]',
    popover: {
      title: "Write with structured blocks",
      description:
        "Add a title and write freely. Type / in an empty block to insert headings, quotes, code, tables, and embeds.",
      side: "top",
      align: "center",
    },
  },
  {
    element: '[data-tour="canvas-toolbar"]',
    popover: {
      title: "Format & organize",
      description:
        "Style selected text, change block types, adjust alignment, or undo and redo edits from the toolbar.",
      side: "bottom",
      align: "start",
    },
  },
  {
    element: '[data-tour="canvas-outline-toggle"]',
    popover: {
      title: "Jump via the post outline",
      description:
        "Toggle the outline rail to see all headings and smoothly jump to any section.",
      side: "bottom",
      align: "end",
    },
  },
  {
    element: '[data-tour="canvas-preview"]',
    popover: {
      title: "Live reader preview",
      description:
        "Hover or click Preview to see how your post looks to readers and inspect the print layout.",
      side: "bottom",
      align: "end",
    },
  },
  {
    element: '[data-tour="canvas-publish"]',
    popover: {
      title: "Publish & promote updates",
      description:
        "Add a description, tags, and custom URL slug, then publish your post or promote newer edits live.",
      side: "bottom",
      align: "end",
    },
  },
];

export function startDashboardTour(options?: {
  onComplete?: () => void;
}): Driver {
  return startProductTour(dashboardTourSteps, options);
}

export function startCanvasTour(options?: { onComplete?: () => void }): Driver {
  return startProductTour(canvasTourSteps, options);
}
