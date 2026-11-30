"use client";

import { type ReactNode, useState } from "react";
import { Moon, Sun } from "lucide-react";
import Image from "next/image";
import { wallPath } from "./reader-links";
import styles from "./reader.module.css";

export function ReaderShell({
  handle,
  name,
  palette,
  children,
}: {
  handle?: string;
  name?: string;
  palette?: string;
  children: ReactNode;
}) {
  const [dark, setDark] = useState(false);
  return (
    <div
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
          <button
            type="button"
            className={styles.themeButton}
            aria-label={dark ? "Use light theme" : "Use dark theme"}
            onClick={() => setDark(!dark)}
          >
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          {handle && (
            <>
              <a
                className={styles.brand}
                href={wallPath(handle)}
                aria-label={name ? name + "’s wall" : "Author wall"}
              >
                <Image
                  unoptimized
                  src="/prototype/images/zukx-inkpot.svg"
                  width={29}
                  height={29}
                  alt=""
                />
              </a>
              <a className={styles.publicHandle} href={wallPath(handle)}>
                @{handle}
              </a>
            </>
          )}
        </div>
      </header>
      <main id="reader-main" tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}
