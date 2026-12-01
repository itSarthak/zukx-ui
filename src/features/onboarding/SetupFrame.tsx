"use client";

import { Moon, Sun } from "lucide-react";
import Image from "next/image";
import type { ReactNode } from "react";
import {
  revealTheme,
  setWorkspaceAppearance,
  useWorkspaceAppearance,
} from "@/shared/workspace-appearance";
import { HalftoneBackground } from "./HalftoneBackground";
import sampleStyles from "./sample.module.css";
import styles from "./setup.module.css";

export function SetupFrame({
  children,
  sample = false,
  preview = false,
}: {
  children: ReactNode;
  sample?: boolean;
  preview?: boolean;
}) {
  const { theme } = useWorkspaceAppearance();
  return (
    <div
      className={styles.frame}
      data-theme={theme}
      data-zukx-surface={sample ? "sample-onboarding" : "author-onboarding"}
    >
      {!sample && <HalftoneBackground />}
      <header className={sample ? sampleStyles.headerInner : styles.header}>
        {sample ? (
          <>
            <span className={sampleStyles.wordmark}>
              <i className={sampleStyles.brandMark} />
              ZUKX
            </span>
            <nav
              className={sampleStyles.progress}
              aria-label="Walkthrough progress"
            >
              <ol>
                {["Write", "Preview"].map((label, index) => (
                  <li
                    key={label}
                    aria-current={
                      Number(preview) === index ? "step" : undefined
                    }
                  >
                    <i className={sampleStyles.stepDot} />
                    {label}
                  </li>
                ))}
              </ol>
            </nav>
          </>
        ) : (
          <span className={styles.mark}>
            <Image
              src="/prototype/images/zukx-inkpot.svg"
              alt="ZUKX"
              width={24}
              height={24}
            />
          </span>
        )}
        <button
          type="button"
          aria-label={
            theme === "light" ? "Switch to dark theme" : "Switch to light theme"
          }
          onClick={(event) =>
            revealTheme(event.currentTarget, () =>
              setWorkspaceAppearance(
                "theme",
                theme === "light" ? "dark" : "light",
              ),
            )
          }
        >
          {theme === "light" ? <Moon size={17} /> : <Sun size={17} />}
        </button>
      </header>
      {children}
    </div>
  );
}
