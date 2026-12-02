"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Spinner } from "./LoadingPrimitives";
import styles from "./loading.module.css";

const MAX_AUTO_RETRIES = 5;
const RETRY_DELAYS_MS = [2_500, 3_500, 5_000, 7_000, 9_000] as const;

export function BackendWakeupFallback({
  title,
  description = "The server is waking up after inactivity. This page will refresh automatically.",
}: {
  title: string;
  description?: string;
}) {
  const router = useRouter();
  const [attempt, setAttempt] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const exhausted = attempt >= MAX_AUTO_RETRIES;

  useEffect(() => {
    if (exhausted) return;
    const delay = RETRY_DELAYS_MS[attempt] ?? 9_000;
    const timer = setTimeout(() => {
      setAttempt((prev) => prev + 1);
      router.refresh();
    }, delay);
    return () => clearTimeout(timer);
  }, [attempt, exhausted, router]);

  function handleRetry() {
    setRefreshing(true);
    setAttempt(0);
    router.refresh();
    setTimeout(() => setRefreshing(false), 1_200);
  }

  return (
    <main className={styles.centeredMain}>
      <section className={styles.onboardingCard} aria-live="polite">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- Static SVG mark in fallback shell. */}
          <img
            src="/prototype/images/zukx-inkpot.svg"
            alt="ZUKX"
            width={26}
            height={26}
          />
          <span
            style={{
              fontSize: "0.8125rem",
              fontWeight: 600,
              color: "var(--zukx-color-muted, #506159)",
            }}
          >
            {exhausted ? "Connection issue" : "Waking up server…"}
          </span>
        </div>

        <h1 className={styles.staticTitle}>{title}</h1>
        <p
          style={{
            margin: 0,
            fontSize: "0.9375rem",
            lineHeight: 1.5,
            color: "var(--zukx-color-muted, #506159)",
          }}
        >
          {exhausted
            ? "The server took longer than expected to respond. Click Try again to reload."
            : description}
        </p>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            marginTop: 6,
          }}
        >
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              fontSize: "0.8125rem",
              color: "var(--zukx-color-muted, #506159)",
            }}
            role="status"
          >
            {!exhausted && (
              <>
                <Spinner size={13} />
                <span>
                  Retrying automatically ({attempt + 1}/{MAX_AUTO_RETRIES})…
                </span>
              </>
            )}
          </span>
          <button
            type="button"
            className={`${styles.staticChromeBtn} ${styles.staticChromePrimary}`}
            style={{ opacity: 1, cursor: "pointer" }}
            disabled={refreshing}
            onClick={handleRetry}
          >
            {refreshing ? (
              <>
                <Spinner size={13} /> Retrying…
              </>
            ) : (
              "Try again"
            )}
          </button>
        </div>
      </section>
    </main>
  );
}
