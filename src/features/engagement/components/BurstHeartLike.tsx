"use client";

import { useState } from "react";
import styles from "./BurstHeartLike.module.css";

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * The Bursting Heart: a native checkbox inside a label. The burst (ring, spring pop, six
 * sparks) plays only when the reader checks it, never on load or when the server reconciles,
 * and never under reduced motion, where only color and fill change.
 */
export function BurstHeartLike({
  label,
  checked,
  count,
  onChange,
  guest = false,
  onGuest,
  disabled = false,
  compact = false,
}: {
  label: string;
  checked: boolean;
  count: number;
  onChange?: (next: boolean) => void;
  /** Guests cannot like: the click is intercepted and the sign-in gate opens instead. */
  guest?: boolean;
  onGuest?: () => void;
  disabled?: boolean;
  compact?: boolean;
}) {
  const [burst, setBurst] = useState(false);
  return (
    <label
      className={styles.control}
      data-compact={compact || undefined}
      data-burst={burst && checked ? "true" : undefined}
      title={label}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        aria-label={`${label}, ${count} ${count === 1 ? "like" : "likes"}`}
        onClick={(event) => {
          if (guest) {
            event.preventDefault();
            onGuest?.();
          }
        }}
        onChange={(event) => {
          // React reports the toggle before the prevented click reverts it.
          if (guest) return;
          const next = event.currentTarget.checked;
          setBurst(next && !prefersReducedMotion());
          onChange?.(next);
        }}
      />
      <span className={styles.iconWrap} aria-hidden="true">
        <svg className={styles.heart} viewBox="0 0 24 24">
          <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
        </svg>
        <span className={styles.sparks}>
          <i />
          <i />
          <i />
          <i />
          <i />
          <i />
        </span>
      </span>
      <span className={styles.count}>{count}</span>
    </label>
  );
}
