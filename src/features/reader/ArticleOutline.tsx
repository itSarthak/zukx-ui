"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import type { Block } from "@/features/canvas/blocks/block-registry";
import { scrollToOutlineTarget } from "@/shared/outline-scroll";
import styles from "./reader.module.css";

function handleOutlineClick(
  event: MouseEvent<HTMLAnchorElement>,
  headingId: string,
) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const target = document.getElementById("reader-" + headingId);
  if (!target) return;
  event.preventDefault();
  target.tabIndex = -1;
  target.focus({ preventScroll: true });
  scrollToOutlineTarget(target);
}

export function ArticleOutline({
  headings,
  floating = false,
}: {
  headings: Block[];
  floating?: boolean;
}) {
  const inlineRef = useRef<HTMLDetailsElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const progressFillRef = useRef<HTMLSpanElement>(null);
  const [showFloating, setShowFloating] = useState(false);

  // Show the floating minimap once the inline "In this article" section scrolls above the viewport.
  useEffect(() => {
    if (!floating || headings.length === 0) return;
    const inlineEl = inlineRef.current;
    if (!inlineEl || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        setShowFloating(
          !entry.isIntersecting && entry.boundingClientRect.top < 0,
        );
      },
      { threshold: 0 },
    );
    observer.observe(inlineEl);
    return () => observer.disconnect();
  }, [floating, headings.length]);

  // Sync active section (scrollspy) via native :target-current or IntersectionObserver fallback.
  useEffect(() => {
    if (!floating || headings.length === 0) return;
    const navEl = navRef.current;
    if (!navEl) return;

    const supportsScrollTargetGroup =
      typeof CSS !== "undefined" &&
      typeof CSS.supports === "function" &&
      CSS.supports("scroll-target-group: auto");

    const links = Array.from(navEl.querySelectorAll<HTMLAnchorElement>("a"));
    if (links.length === 0) return;

    if (supportsScrollTargetGroup) {
      const syncAriaCurrent = () => {
        const currentLink =
          navEl.querySelector<HTMLAnchorElement>("a:target-current");
        links.forEach((link) => {
          link.setAttribute(
            "aria-current",
            link === currentLink ? "true" : "false",
          );
        });
      };
      syncAriaCurrent();
      document.addEventListener("scrollend", syncAriaCurrent);
      return () => document.removeEventListener("scrollend", syncAriaCurrent);
    }

    const targets = headings
      .map((h) => document.getElementById("reader-" + h.id))
      .filter((el): el is HTMLElement => el !== null);
    if (targets.length === 0) return;

    const setActiveId = (activeId: string | null) => {
      links.forEach((link) => {
        const isActive =
          activeId !== null &&
          link.getAttribute("href") ===
            "#reader-" + encodeURIComponent(activeId);
        link.classList.toggle("target-current", isActive);
        link.setAttribute("aria-current", isActive ? "true" : "false");
      });
    };

    const pickActiveFromScroll = () => {
      const anchorY = window.innerHeight * 0.25;
      let current: HTMLElement | null = null;
      for (const target of targets) {
        if (target.getBoundingClientRect().top <= anchorY) {
          current = target;
        } else {
          break;
        }
      }
      if (!current && targets[0]) {
        current = targets[0];
      }
      const id = current ? current.id.replace(/^reader-/, "") : null;
      setActiveId(id);
    };

    pickActiveFromScroll();

    const observer =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(pickActiveFromScroll, {
            rootMargin: "-15% 0px -70% 0px",
            threshold: 0,
          })
        : null;
    targets.forEach((target) => observer?.observe(target));
    window.addEventListener("scroll", pickActiveFromScroll, { passive: true });
    return () => {
      observer?.disconnect();
      window.removeEventListener("scroll", pickActiveFromScroll);
    };
  }, [floating, headings]);

  // Fallback reading progress fill when CSS scroll-driven animations are not supported.
  useEffect(() => {
    if (!floating || headings.length === 0) return;
    const fillEl = progressFillRef.current;
    if (!fillEl) return;

    const supportsScrollTimeline =
      typeof CSS !== "undefined" &&
      typeof CSS.supports === "function" &&
      CSS.supports("animation-timeline", "scroll()");
    if (supportsScrollTimeline) return;

    const updateProgress = () => {
      const scrollable =
        document.documentElement.scrollHeight - window.innerHeight;
      const ratio =
        scrollable > 0
          ? Math.min(1, Math.max(0, window.scrollY / scrollable))
          : 0;
      fillEl.style.transform = `scaleY(${ratio})`;
    };
    updateProgress();
    window.addEventListener("scroll", updateProgress, { passive: true });
    window.addEventListener("resize", updateProgress, { passive: true });
    return () => {
      window.removeEventListener("scroll", updateProgress);
      window.removeEventListener("resize", updateProgress);
    };
  }, [floating, headings.length]);

  if (headings.length === 0) return null;

  return (
    <>
      <details ref={inlineRef} className={styles.publicationContents}>
        <summary>In this article</summary>
        <ol>
          {headings.map((heading) => (
            <li
              key={heading.id}
              data-depth={heading.type === "subheading" ? 2 : 1}
            >
              <a
                href={"#reader-" + encodeURIComponent(heading.id)}
                onClick={(event) => handleOutlineClick(event, heading.id)}
              >
                {heading.text}
              </a>
            </li>
          ))}
        </ol>
      </details>

      {floating && (
        <aside
          className={styles.floatingOutline}
          aria-label="Floating article outline"
          data-visible={showFloating}
          aria-hidden={!showFloating}
          inert={!showFloating}
        >
          <div className={styles.floatingProgressTrack} aria-hidden="true">
            <span
              ref={progressFillRef}
              className={styles.floatingProgressFill}
            />
          </div>
          <div className={styles.floatingBody}>
            <div className={styles.floatingTitle} aria-hidden="true">
              In this article
            </div>
            <nav
              ref={navRef}
              className={styles.floatingNav}
              aria-label="Article sections"
            >
              {headings.map((heading) => (
                <a
                  key={heading.id}
                  href={"#reader-" + encodeURIComponent(heading.id)}
                  className={styles.floatingLink}
                  data-depth={heading.type === "subheading" ? 2 : 1}
                  onClick={(event) => handleOutlineClick(event, heading.id)}
                >
                  <span className={styles.floatingBar} aria-hidden="true" />
                  <span className={styles.floatingLabel}>{heading.text}</span>
                </a>
              ))}
            </nav>
          </div>
        </aside>
      )}
    </>
  );
}
