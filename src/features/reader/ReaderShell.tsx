"use client";

import {
  type ReactNode,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Moon, Sun } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import {
  getSystemTheme,
  revealTheme,
  subscribeSystemTheme,
} from "@/shared/workspace-appearance";
import { wallPath } from "./reader-links";
import styles from "./reader.module.css";

export function ReaderShell({
  handle,
  palette,
  children,
}: {
  handle?: string;
  name?: string;
  palette?: string;
  children: ReactNode;
}) {
  const systemDark = useSyncExternalStore(
    subscribeSystemTheme,
    () => getSystemTheme() === "dark",
    () => false,
  );
  const [override, setOverride] = useState<boolean | null>(null);
  const dark = override ?? systemDark;
  const surface = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const hide = (event: PageTransitionEvent) => {
      if (event.persisted && surface.current) surface.current.hidden = true;
    };
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", restore);
    return () => {
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", restore);
    };
  }, []);
  return (
    <div
      ref={surface}
      className={styles.publicReader}
      data-zukx-surface="workspace"
      data-theme={dark ? "dark" : "light"}
      data-palette={palette}
    >
      <a className={styles.skipLink} href="#reader-main">
        Skip to content
      </a>
      <header className={styles.publicHeader}>
        <div className={styles.publicBar}>
          <div className={styles.publicIdentity}>
            <Link className={styles.brand} href="/" aria-label="ZUKX home">
              <Image
                unoptimized
                src="/prototype/images/zukx-inkpot.svg"
                width={29}
                height={29}
                alt=""
              />
            </Link>
            {handle && (
              <a className={styles.publicHandle} href={wallPath(handle)}>
                @{handle}
              </a>
            )}
          </div>
          <button
            type="button"
            className={styles.themeButton}
            aria-label={dark ? "Use light theme" : "Use dark theme"}
            onClick={(event) =>
              revealTheme(event.currentTarget, () =>
                setOverride((current) => {
                  const next = !(current ?? systemDark);
                  return next === systemDark ? null : next;
                }),
              )
            }
          >
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>
      </header>
      <main id="reader-main" tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}
