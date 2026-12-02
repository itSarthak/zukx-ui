"use client";

import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import styles from "./loading.module.css";

/**
 * Thin top-of-viewport progress bar for App Router navigations and SSR transitions.
 * Starts when a same-origin internal link is clicked and clears when the route commits.
 */
export function NavigationProgress() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const routeKey = `${pathname}?${searchParams.toString()}`;
  const [navigating, setNavigating] = useState(false);
  const [prevRouteKey, setPrevRouteKey] = useState(routeKey);

  if (routeKey !== prevRouteKey) {
    setPrevRouteKey(routeKey);
    if (navigating) setNavigating(false);
  }

  useEffect(() => {
    function handleClick(event: MouseEvent) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      const anchor = (event.target as HTMLElement | null)?.closest("a");
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (
        !href ||
        href.startsWith("#") ||
        anchor.target === "_blank" ||
        anchor.hasAttribute("download")
      ) {
        return;
      }
      try {
        const target = new URL(href, window.location.origin);
        if (target.origin !== window.location.origin) return;
        const nextKey = `${target.pathname}?${target.searchParams.toString()}`;
        if (nextKey !== routeKey) {
          setNavigating(true);
        }
      } catch {
        // Ignore malformed URLs.
      }
    }

    document.addEventListener("click", handleClick, true);
    return () => document.removeEventListener("click", handleClick, true);
  }, [routeKey]);

  useEffect(() => {
    if (!navigating) return;
    const safetyTimer = setTimeout(() => setNavigating(false), 15000);
    return () => clearTimeout(safetyTimer);
  }, [navigating]);

  if (!navigating) return null;

  return (
    <div
      className={styles.topProgress}
      role="progressbar"
      aria-label="Loading page"
      aria-valuetext="Loading"
    >
      <div className={styles.topProgressBar} />
    </div>
  );
}
