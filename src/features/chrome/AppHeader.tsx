"use client";

import type { ReactNode } from "react";
import { Moon, Settings, Sun } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { NotificationBell } from "@/features/engagement/components/NotificationBell";
import { useViewer } from "@/features/engagement/state/ViewerProvider";
import { revealTheme } from "@/shared/workspace-appearance";
import styles from "./app-header.module.css";

/**
 * The one header every screen except the canvas shares. The shell (brand, divider, theme toggle)
 * is the same everywhere; what the viewer is signed in as decides the rest:
 *
 * - guest: theme toggle only;
 * - signed in: theme toggle (when the screen offers one), notifications, settings, in that order, preceded by any `actions`
 *   the screen contributes, such as the dashboard's Create blog button.
 *
 * Notifications open through `LibraryProvider` (a popover on laptops, the inbox view on phones),
 * so a screen that renders this header must also render `LibrarySheet` and wrap its content in
 * `LibraryArticle`.
 */
export function AppHeader({
  brandHref = "/",
  brandLabel = "ZUKX home",
  identity,
  actions,
  dark,
  onToggleTheme,
  onOpenSettings,
}: {
  brandHref?: string;
  brandLabel?: string;
  /** Shown after the brand and a divider, for example the author's handle. */
  identity?: ReactNode;
  /** Signed-in only, rendered before the theme toggle. */
  actions?: ReactNode;
  dark: boolean;
  /** Omit to leave the theme toggle out, as the dashboard does (its theme lives in Settings). */
  onToggleTheme?: (nextDark: boolean) => void;
  onOpenSettings: () => void;
}) {
  const { status, viewer } = useViewer();
  const signedIn = status === "ready" && viewer !== null;
  return (
    <header className={styles.root}>
      <div className={styles.bar}>
        <div className={styles.identity}>
          <Link
            className={styles.brand}
            href={brandHref}
            aria-label={brandLabel}
          >
            <Image
              unoptimized
              src="/prototype/images/zukx-inkpot.svg"
              width={29}
              height={29}
              alt=""
            />
          </Link>
          {identity && (
            <>
              <span className={styles.divider} aria-hidden="true" />
              {identity}
            </>
          )}
        </div>
        <nav aria-label="Workspace actions" className={styles.actions}>
          {signedIn && actions}
          {onToggleTheme && (
            <button
              type="button"
              className={styles.iconButton}
              aria-label={dark ? "Use light theme" : "Use dark theme"}
              onClick={(event) =>
                revealTheme(event.currentTarget, () => onToggleTheme(!dark))
              }
            >
              {dark ? (
                <Sun size={18} aria-hidden="true" />
              ) : (
                <Moon size={18} aria-hidden="true" />
              )}
            </button>
          )}
          {signedIn && (
            <>
              <span className={styles.slot} data-tour="header-notifications">
                <NotificationBell />
              </span>
              <button
                type="button"
                className={styles.iconButton}
                data-tour="header-settings"
                aria-label="Settings"
                title="Settings"
                onClick={onOpenSettings}
              >
                <Settings size={17} aria-hidden="true" />
              </button>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
