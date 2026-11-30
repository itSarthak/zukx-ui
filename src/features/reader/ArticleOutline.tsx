"use client";

import type { Block } from "@/features/canvas/blocks/block-registry";
import styles from "./reader.module.css";

export function ArticleOutline({ headings }: { headings: Block[] }) {
  if (headings.length < 3) return null;
  return (
    <details className={styles.publicationContents}>
      <summary>In this article</summary>
      <ol>
        {headings.map((heading) => (
          <li key={heading.id}>
            <a
              href={"#reader-" + encodeURIComponent(heading.id)}
              onClick={(event) => {
                if (
                  event.metaKey ||
                  event.ctrlKey ||
                  event.shiftKey ||
                  event.altKey
                )
                  return;
                const target = document.getElementById("reader-" + heading.id);
                if (!target) return;
                event.preventDefault();
                target.tabIndex = -1;
                target.focus({ preventScroll: true });
                target.scrollIntoView({
                  behavior: matchMedia("(prefers-reduced-motion: reduce)")
                    .matches
                    ? "instant"
                    : "smooth",
                });
              }}
            >
              {heading.text}
            </a>
          </li>
        ))}
      </ol>
    </details>
  );
}
