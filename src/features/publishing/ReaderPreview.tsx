"use client";

import { Eye, Printer, X } from "lucide-react";
import { useState, type PointerEvent } from "react";
import Image from "next/image";
import { ReaderBody } from "@/shared/reader/ReaderBody";
import type { ReaderDocument } from "@/shared/reader/project-draft";
import { PublicationModal } from "./PublicationModal";
import styles from "./publishing.module.css";
import "./reader-print.css";

export const readerPalettes = [
  {
    key: "green",
    name: "Green",
    colors: ["#f2f5f3", "#aee5c3", "#215942", "#101715"],
  },
  {
    key: "mono",
    name: "Monochrome",
    colors: ["#f2f2f2", "#bababa", "#515151", "#141414"],
  },
  {
    key: "blue",
    name: "Blue",
    colors: ["#edf3fb", "#b1d0ff", "#254f92", "#111925"],
  },
];

function PreviewContent({ article }: { article: ReaderDocument }) {
  return (
    <article className={styles.reader}>
      <h1>{article.title || "Untitled post"}</h1>
      {article.coverAssetId && (
        <Image
          unoptimized
          className={styles.cover}
          src={
            "/api/me/assets/" +
            encodeURIComponent(article.coverAssetId) +
            "/content"
          }
          width={680}
          height={450}
          alt=""
        />
      )}
      <ReaderBody blocks={article.blocks} owner />
      {article.tagLabels.length > 0 && (
        <div className={styles.tags}>
          {article.tagLabels.map((tag) => (
            <span key={tag}>{tag}</span>
          ))}
        </div>
      )}
    </article>
  );
}

export function ReaderPreview({
  article,
  onClose,
  live = false,
  theme = "light",
  printOnOpen = false,
}: {
  article: ReaderDocument;
  onClose: () => void;
  live?: boolean;
  theme?: string;
  printOnOpen?: boolean;
}) {
  const palette = readerPalettes[article.readerThemeCode - 1]?.key ?? "green";
  return (
    <PublicationModal
      title={live ? "Published snapshot" : "Reader preview"}
      className={styles.preview + " zukx-print-preview"}
      onClose={onClose}
      palette={palette}
      wide={article.wide}
      theme={theme}
      actions={
        <button
          type="button"
          className={styles.button}
          ref={
            printOnOpen
              ? (button) => {
                  if (button) {
                    const frame = requestAnimationFrame(() => window.print());
                    return () => cancelAnimationFrame(frame);
                  }
                }
              : undefined
          }
          onClick={() => window.print()}
        >
          <Printer size={16} />
          Print
        </button>
      }
    >
      <PreviewContent article={article} />
    </PublicationModal>
  );
}

export function PreviewButton({
  article,
  theme,
  onOpen,
}: {
  article: ReaderDocument;
  theme: string;
  onOpen: () => void;
}) {
  const [top, setTop] = useState<number | null>(null);
  function enter(event: PointerEvent<HTMLButtonElement>) {
    if (event.pointerType === "mouse")
      setTop(event.currentTarget.getBoundingClientRect().bottom);
  }
  return (
    <div
      className={styles.previewAnchor}
      onPointerLeave={() => setTop(null)}
      onKeyDown={(event) => {
        if (event.key === "Escape") setTop(null);
      }}
    >
      <button
        type="button"
        className={styles.button}
        onPointerEnter={enter}
        onClick={() => {
          setTop(null);
          onOpen();
        }}
      >
        <Eye size={16} />
        Preview
      </button>
      {top !== null && (
        <section
          className={styles.hover}
          style={{ top }}
          data-wide={article.wide || undefined}
          data-zukx-surface="workspace"
          data-theme={theme}
          data-palette={
            readerPalettes[article.readerThemeCode - 1]?.key ?? "green"
          }
          aria-label="Reader preview"
        >
          <div className={styles.header}>
            <h2>Reader preview</h2>
            <button
              type="button"
              className={styles.close}
              aria-label="Close preview"
              onClick={() => setTop(null)}
            >
              <X size={17} />
            </button>
          </div>
          <PreviewContent article={article} />
        </section>
      )}
    </div>
  );
}
