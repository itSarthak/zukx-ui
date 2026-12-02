"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import styles from "./loading.module.css";

/** Inline accessible spinner matching current text color. */
export function Spinner({
  size = 14,
  label,
  className = "",
}: {
  size?: number;
  label?: string;
  className?: string;
}) {
  return (
    <span
      className={`${styles.spinner} ${className}`.trim()}
      style={{ width: size, height: size }}
      role={label ? "status" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    />
  );
}

/** Shimmering skeleton block for layout placeholders. */
export function Skeleton({
  width = "100%",
  height = 14,
  radius,
  className = "",
  style,
}: {
  width?: string | number;
  height?: string | number;
  radius?: string | number;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <span
      aria-hidden="true"
      className={`${styles.skeleton} ${className}`.trim()}
      style={{
        width,
        height,
        ...(radius !== undefined ? { borderRadius: radius } : {}),
        ...style,
      }}
    />
  );
}

/** Swaps button content to a spinner + busy label when an async action is in flight. */
export function BusyButtonContent({
  busy,
  idle,
  busyLabel,
  spinnerSize = 14,
}: {
  busy: boolean;
  idle: ReactNode;
  busyLabel?: string;
  spinnerSize?: number;
}) {
  if (!busy) return <>{idle}</>;
  return (
    <>
      <Spinner size={spinnerSize} />
      {busyLabel ?? idle}
    </>
  );
}

/**
 * Appears only if loading persists past `delayMs`, reassuring the user
 * when the backend is waking up from idle sleep.
 */
export function ColdStartHint({
  active,
  delayMs = 2400,
  message = "Waking up server… This may take a few seconds.",
}: {
  active: boolean;
  delayMs?: number;
  message?: string;
}) {
  const [visible, setVisible] = useState(false);
  const [prevActive, setPrevActive] = useState(active);

  if (active !== prevActive) {
    setPrevActive(active);
    if (!active && visible) setVisible(false);
  }

  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => setVisible(true), delayMs);
    return () => clearTimeout(timer);
  }, [active, delayMs]);

  if (!active || !visible) return null;
  return (
    <div className={styles.coldStartHint} role="status" aria-live="polite">
      <Spinner size={12} />
      <span>{message}</span>
    </div>
  );
}

/** Pulsating overlay for image/media containers while an upload is in flight. */
export function UploadOverlay({ label = "Uploading…" }: { label?: string }) {
  return (
    <div className={styles.uploadOverlay} role="status" aria-live="polite">
      <Spinner size={18} />
      <span>{label}</span>
    </div>
  );
}
