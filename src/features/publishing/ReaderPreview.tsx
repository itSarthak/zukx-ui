"use client";

import { Eye, Printer, X } from "lucide-react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
} from "react";
import Image from "next/image";
import { paletteSwatches } from "@/shared/styles/palette-swatches";
import { ArticleOutline } from "@/features/reader/ArticleOutline";
import { extractOutlineHeadings } from "@/features/reader/reader-outline";
import { ReaderBody } from "@/shared/reader/ReaderBody";
import type { ReaderDocument } from "@/shared/reader/project-draft";
import { PublicationModal } from "./PublicationModal";
import styles from "./publishing.module.css";
import "./reader-print.css";

export const readerPalettes = [
  {
    key: "green",
    name: "Green",
    colors: paletteSwatches("green"),
  },
  {
    key: "mono",
    name: "Monochrome",
    colors: paletteSwatches("mono"),
  },
  {
    key: "blue",
    name: "Blue",
    colors: paletteSwatches("blue"),
  },
];

function PreviewContent({ article }: { article: ReaderDocument }) {
  const headings = extractOutlineHeadings(article.blocks);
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
      <ArticleOutline headings={headings} />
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
  theme,
  printOnOpen = false,
  returnFocusTo,
}: {
  article: ReaderDocument;
  onClose: () => void;
  live?: boolean;
  theme?: string;
  printOnOpen?: boolean;
  returnFocusTo?: HTMLElement | null;
}) {
  const palette = readerPalettes[article.readerThemeCode - 1]?.key ?? "mono";
  return (
    <PublicationModal
      title={live ? "Published snapshot" : "Reader preview"}
      className={styles.preview + " zukx-print-preview"}
      onClose={onClose}
      returnFocusTo={returnFocusTo}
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

type PreviewPhase = "closed" | "pending" | "open" | "closing";

export function PreviewButton({
  article,
  theme,
  onOpen,
  previewing = false,
}: {
  article: ReaderDocument;
  theme: string;
  onOpen: () => void;
  previewing?: boolean;
}) {
  const [phase, setPhase] = useState<PreviewPhase>("closed");
  const currentPhase = useRef<PreviewPhase>("closed");
  const transitionTo = useCallback((next: PreviewPhase) => {
    currentPhase.current = next;
    setPhase(next);
  }, []);
  const button = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLElement>(null);
  const openTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const exitTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const visible = phase === "open";
  const mounted = visible || phase === "closing";

  const clearTimers = useCallback(() => {
    clearTimeout(openTimer.current);
    clearTimeout(leaveTimer.current);
    clearTimeout(exitTimer.current);
  }, []);

  const delay = useCallback((name: string, fallback: number) => {
    const trigger = button.current;
    const value = trigger
      ? parseFloat(getComputedStyle(trigger).getPropertyValue(name))
      : NaN;
    return Number.isFinite(value) ? value : fallback;
  }, []);

  const dismiss = useCallback(() => {
    const phase = currentPhase.current;
    if (phase === "closed" || phase === "closing") return;
    clearTimers();
    if (card.current?.contains(document.activeElement))
      button.current?.focus({ preventScroll: true });
    if (phase === "pending") {
      transitionTo("closed");
      return;
    }
    transitionTo("closing");
    const motion = delay("--zukx-duration-tooltip-preview", 160);
    exitTimer.current = setTimeout(
      () => transitionTo("closed"),
      motion ? delay("--zukx-delay-preview-hover-cleanup", 170) : 0,
    );
  }, [clearTimers, delay, transitionTo]);

  useEffect(() => clearTimers, [clearTimers]);

  useEffect(() => {
    if (phase !== "open" && phase !== "pending") return;
    const escape = (event: KeyboardEvent) => {
      if (!event.defaultPrevented && event.key === "Escape") dismiss();
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [phase, dismiss]);

  useLayoutEffect(() => {
    if (!mounted) return;
    const trigger = button.current;
    const panel = card.current;
    if (!trigger || !panel) return;
    const position = () => {
      const bottom = trigger.getBoundingClientRect().bottom;
      panel.style.top =
        Math.max(
          0,
          Math.min(bottom, window.innerHeight - panel.offsetHeight - 8),
        ) + "px";
    };
    position();
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(position);
    observer?.observe(trigger);
    observer?.observe(panel);
    window.addEventListener("scroll", position, true);
    window.addEventListener("resize", position);
    return () => {
      observer?.disconnect();
      window.removeEventListener("scroll", position, true);
      window.removeEventListener("resize", position);
    };
  }, [mounted]);

  function enter(event: PointerEvent) {
    if (event.pointerType !== "mouse" || event.buttons) return;
    clearTimeout(leaveTimer.current);
    clearTimeout(exitTimer.current);
    const phase = currentPhase.current;
    if (phase === "closing") transitionTo("open");
    if (phase !== "closed") return;
    transitionTo("pending");
    openTimer.current = setTimeout(
      () => transitionTo("open"),
      delay("--zukx-delay-preview-hover-open", 280),
    );
  }

  function leave() {
    if (currentPhase.current === "pending") dismiss();
    else if (currentPhase.current === "open") {
      clearTimeout(leaveTimer.current);
      leaveTimer.current = setTimeout(
        dismiss,
        delay("--zukx-delay-preview-hover-close", 150),
      );
    }
  }

  return (
    <div className={styles.previewAnchor} data-tour="canvas-preview">
      <button
        ref={button}
        type="button"
        className={styles.button + " " + styles.previewButton}
        data-previewing={visible || previewing || undefined}
        onPointerEnter={enter}
        onPointerLeave={leave}
        onClick={() => {
          clearTimers();
          transitionTo("closed");
          onOpen();
        }}
      >
        <Eye size={16} aria-hidden="true" />
        <span className={styles.previewLabel}>Preview</span>
      </button>
      {mounted && (
        <section
          ref={card}
          className={styles.hover}
          data-open={visible}
          inert={!visible}
          aria-hidden={!visible}
          onPointerEnter={enter}
          onPointerLeave={leave}
          data-wide={article.wide || undefined}
          data-zukx-surface="workspace"
          data-theme={theme}
          data-palette={
            readerPalettes[article.readerThemeCode - 1]?.key ?? "mono"
          }
          aria-label="Reader preview"
        >
          <div className={styles.header}>
            <h2>Reader preview</h2>
            <button
              type="button"
              className={styles.close}
              aria-label="Close preview"
              onClick={dismiss}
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
