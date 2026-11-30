"use client";

import { Moon, Sun } from "lucide-react";
import Image from "next/image";
import { useState, type ReactNode } from "react";
import { HalftoneBackground } from "./HalftoneBackground";
import styles from "./setup.module.css";

export function SetupFrame({
  children,
  sample = false,
}: {
  children: ReactNode;
  sample?: boolean;
}) {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  return (
    <div
      className={styles.frame}
      data-theme={theme}
      data-zukx-surface={sample ? "sample-onboarding" : "author-onboarding"}
    >
      {!sample && <HalftoneBackground />}
      <header className={styles.header}>
        <span className={styles.mark}>
          <Image
            src="/prototype/images/zukx-inkpot.svg"
            alt="ZUKX"
            width={24}
            height={24}
          />
        </span>
        <button
          type="button"
          aria-label={
            theme === "light" ? "Switch to dark theme" : "Switch to light theme"
          }
          onClick={() => setTheme(theme === "light" ? "dark" : "light")}
        >
          {theme === "light" ? <Moon size={17} /> : <Sun size={17} />}
        </button>
      </header>
      {children}
    </div>
  );
}
