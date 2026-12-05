"use client";

import { ChevronDown, Eye, ExternalLink, Link2, Plus, X } from "lucide-react";
import { Spinner } from "@/shared/ui/loading/LoadingPrimitives";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
  type RefObject,
} from "react";
import { wallPath } from "@/features/reader/reader-links";
import { WallPreviewBody } from "./WallPreview";
import styles from "./posts.module.css";

type PreviewPhase = "closed" | "pending" | "open" | "closing";
type Point = { x: number; y: number };

function cross(o: Point, a: Point, b: Point) {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

function pointInTriangle(p: Point, a: Point, b: Point, c: Point) {
  const d1 = cross(p, a, b);
  const d2 = cross(p, b, c);
  const d3 = cross(p, c, a);
  const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(hasNeg && hasPos);
}

function isMovingTowardCard(
  pointer: Point,
  anchor: Point,
  cardRect: DOMRect,
  placement: "left" | "below",
) {
  if (cardRect.width === 0 || cardRect.height === 0) return false;
  if (placement === "left") {
    return pointInTriangle(
      pointer,
      { x: anchor.x + 12, y: anchor.y },
      { x: cardRect.right, y: cardRect.top - 24 },
      { x: cardRect.right, y: cardRect.bottom + 24 },
    );
  }
  return pointInTriangle(
    pointer,
    { x: anchor.x, y: anchor.y - 12 },
    { x: cardRect.left - 24, y: cardRect.top },
    { x: cardRect.right + 24, y: cardRect.top },
  );
}

export function SplitButton({
  primaryRef,
  creating,
  handle,
  theme,
  onCreate,
  onCopyWallLink,
  onPreviewWall,
}: {
  primaryRef: RefObject<HTMLButtonElement | null>;
  creating: boolean;
  handle: string;
  theme: string;
  onCreate: () => void;
  onCopyWallLink: () => void;
  onPreviewWall: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [hoverPhase, setHoverPhase] = useState<PreviewPhase>("closed");
  const currentPhase = useRef<PreviewPhase>("closed");
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const previewBtnRef = useRef<HTMLButtonElement>(null);
  const hoverCardRef = useRef<HTMLElement>(null);
  const bridgeRef = useRef<HTMLDivElement>(null);
  const placementRef = useRef<"left" | "below">("left");
  const exitPointRef = useRef<Point | null>(null);
  const openTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const exitTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const triggerId = useId();

  const transitionHover = useCallback((next: PreviewPhase) => {
    currentPhase.current = next;
    setHoverPhase(next);
  }, []);

  const clearHoverTimers = useCallback(() => {
    clearTimeout(openTimer.current);
    clearTimeout(leaveTimer.current);
    clearTimeout(exitTimer.current);
  }, []);

  const readDelay = useCallback((name: string, fallback: number) => {
    const trigger = previewBtnRef.current;
    const value = trigger
      ? parseFloat(getComputedStyle(trigger).getPropertyValue(name))
      : NaN;
    return Number.isFinite(value) ? value : fallback;
  }, []);

  const leaveGraceMs = useCallback(
    () => Math.max(readDelay("--zukx-delay-preview-hover-close", 150), 340),
    [readDelay],
  );

  const dismissHover = useCallback(
    (restoreFocus = false) => {
      const phase = currentPhase.current;
      if (phase === "closed" || phase === "closing") return;
      clearHoverTimers();
      exitPointRef.current = null;
      if (
        restoreFocus &&
        hoverCardRef.current?.contains(document.activeElement)
      ) {
        previewBtnRef.current?.focus({ preventScroll: true });
      }
      if (phase === "pending") {
        transitionHover("closed");
        return;
      }
      transitionHover("closing");
      const motion = readDelay("--zukx-duration-tooltip-preview", 160);
      exitTimer.current = setTimeout(
        () => transitionHover("closed"),
        motion ? readDelay("--zukx-delay-preview-hover-cleanup", 170) : 0,
      );
    },
    [clearHoverTimers, readDelay, transitionHover],
  );

  const closeMenu = useCallback(() => {
    clearHoverTimers();
    exitPointRef.current = null;
    transitionHover("closed");
    setOpen(false);
  }, [clearHoverTimers, transitionHover]);

  useEffect(() => clearHoverTimers, [clearHoverTimers]);

  useEffect(() => {
    if (!open) return;
    function handleOutside(event: globalThis.PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        closeMenu();
      }
    }
    function handleFocusOut(event: FocusEvent) {
      if (
        event.target instanceof Node &&
        !containerRef.current?.contains(event.target)
      ) {
        closeMenu();
      }
    }
    document.addEventListener("pointerdown", handleOutside);
    document.addEventListener("focusin", handleFocusOut);
    return () => {
      document.removeEventListener("pointerdown", handleOutside);
      document.removeEventListener("focusin", handleFocusOut);
    };
  }, [closeMenu, open]);

  const hoverVisible = hoverPhase === "open";
  const hoverMounted = open && (hoverVisible || hoverPhase === "closing");

  useEffect(() => {
    if (hoverPhase !== "open" && hoverPhase !== "pending") return;
    const onEscape = (event: KeyboardEvent) => {
      if (!event.defaultPrevented && event.key === "Escape") {
        event.stopPropagation();
        dismissHover(true);
      }
    };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [dismissHover, hoverPhase]);

  useEffect(() => {
    if (!hoverVisible) return;
    const onPointerMove = (event: globalThis.PointerEvent) => {
      if (event.pointerType && event.pointerType !== "mouse") return;
      const target = event.target instanceof Node ? event.target : null;
      if (
        target &&
        (previewBtnRef.current?.contains(target) ||
          hoverCardRef.current?.contains(target) ||
          bridgeRef.current?.contains(target))
      ) {
        exitPointRef.current = null;
        clearTimeout(leaveTimer.current);
        return;
      }
      const anchor = exitPointRef.current;
      const card = hoverCardRef.current;
      if (!anchor || !card) return;
      const cardRect = card.getBoundingClientRect();
      if (
        isMovingTowardCard(
          { x: event.clientX, y: event.clientY },
          anchor,
          cardRect,
          placementRef.current,
        )
      ) {
        clearTimeout(leaveTimer.current);
        leaveTimer.current = setTimeout(() => dismissHover(), leaveGraceMs());
      }
    };
    document.addEventListener("pointermove", onPointerMove);
    return () => document.removeEventListener("pointermove", onPointerMove);
  }, [dismissHover, hoverVisible, leaveGraceMs]);

  useLayoutEffect(() => {
    if (!hoverMounted) return;
    const menu = menuRef.current;
    const item = previewBtnRef.current;
    const card = hoverCardRef.current;
    if (!menu || !item || !card) return;
    const position = () => {
      const menuRect = menu.getBoundingClientRect();
      const itemRect = item.getBoundingClientRect();
      const cardWidth = card.offsetWidth || 580;
      const cardHeight = card.offsetHeight || 420;
      const bridge = bridgeRef.current;
      if (menuRect.left >= cardWidth + 16) {
        placementRef.current = "left";
        const cardLeft = Math.max(12, menuRect.left - cardWidth - 6);
        const cardTop = Math.max(
          12,
          Math.min(itemRect.top - 8, window.innerHeight - cardHeight - 12),
        );
        card.style.left = cardLeft + "px";
        card.style.top = cardTop + "px";
        if (bridge) {
          const bridgeTop = Math.min(itemRect.top - 8, cardTop);
          const bridgeBottom = Math.max(
            itemRect.bottom + 24,
            Math.min(cardTop + cardHeight, cardTop + 320),
          );
          const bridgeLeft = cardLeft + cardWidth - 2;
          const bridgeWidth = Math.max(8, menuRect.left - bridgeLeft + 5);
          bridge.style.left = bridgeLeft + "px";
          bridge.style.top = bridgeTop + "px";
          bridge.style.width = bridgeWidth + "px";
          bridge.style.height = Math.max(0, bridgeBottom - bridgeTop) + "px";
        }
      } else {
        placementRef.current = "below";
        const cardLeft = Math.max(12, window.innerWidth - cardWidth - 12);
        const cardTop = Math.max(
          12,
          Math.min(menuRect.bottom + 6, window.innerHeight - cardHeight - 12),
        );
        card.style.left = cardLeft + "px";
        card.style.top = cardTop + "px";
        if (bridge) {
          const bridgeTop = Math.min(itemRect.bottom, menuRect.bottom) - 2;
          const bridgeLeft = Math.min(cardLeft, menuRect.left);
          const bridgeRight = Math.max(cardLeft + cardWidth, menuRect.right);
          bridge.style.left = bridgeLeft + "px";
          bridge.style.top = bridgeTop + "px";
          bridge.style.width = Math.max(0, bridgeRight - bridgeLeft) + "px";
          bridge.style.height = Math.max(8, cardTop - bridgeTop + 4) + "px";
        }
      }
    };
    position();
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(position);
    observer?.observe(card);
    observer?.observe(menu);
    window.addEventListener("scroll", position, true);
    window.addEventListener("resize", position);
    return () => {
      observer?.disconnect();
      window.removeEventListener("scroll", position, true);
      window.removeEventListener("resize", position);
    };
  }, [hoverMounted, hoverVisible]);

  function enterHover(event: PointerEvent) {
    if (event.pointerType !== "mouse" || event.buttons) return;
    exitPointRef.current = null;
    clearTimeout(leaveTimer.current);
    clearTimeout(exitTimer.current);
    const phase = currentPhase.current;
    if (phase === "closing") transitionHover("open");
    if (phase !== "closed") return;
    transitionHover("pending");
    openTimer.current = setTimeout(
      () => transitionHover("open"),
      readDelay("--zukx-delay-preview-hover-open", 280),
    );
  }

  function leaveHover(event: PointerEvent) {
    if (currentPhase.current === "pending") dismissHover();
    else if (currentPhase.current === "open") {
      if (event.currentTarget === previewBtnRef.current) {
        if (event.clientX || event.clientY) {
          exitPointRef.current = { x: event.clientX, y: event.clientY };
        }
      }
      clearTimeout(leaveTimer.current);
      leaveTimer.current = setTimeout(() => dismissHover(), leaveGraceMs());
    }
  }

  function menuItems() {
    return [
      ...(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ??
        []),
    ];
  }

  function openAndFocusFirst() {
    setOpen(true);
    requestAnimationFrame(() => {
      menuItems()[0]?.focus();
    });
  }

  function handleMenuKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      closeMenu();
      triggerRef.current?.focus();
      return;
    }
    if (event.key === "Tab") {
      closeMenu();
      return;
    }
    const items = menuItems();
    if (!items.length) return;
    const current = items.indexOf(document.activeElement as HTMLElement);
    let next = -1;
    if (event.key === "ArrowDown") {
      next = (current + 1) % items.length;
    } else if (event.key === "ArrowUp") {
      next = (current - 1 + items.length) % items.length;
    } else if (event.key === "Home") {
      next = 0;
    } else if (event.key === "End") {
      next = items.length - 1;
    }
    if (next >= 0) {
      event.preventDefault();
      items[next]?.focus();
    }
  }

  return (
    <div ref={containerRef} className={styles.splitContainer}>
      <div
        className={styles.splitPill}
        data-zukx-shimmer=""
        data-disabled={creating || undefined}
        data-open={open || undefined}
      >
        <button
          ref={primaryRef}
          type="button"
          className={styles.splitPrimary}
          data-tour="dashboard-create"
          onClick={onCreate}
          disabled={creating}
          aria-busy={creating || undefined}
        >
          {creating ? (
            <Spinner size={15} />
          ) : (
            <Plus size={17} aria-hidden="true" />
          )}
          <span>{creating ? "Creating…" : "Create blog"}</span>
        </button>
        <span className={styles.splitDivider} aria-hidden="true" />
        <button
          ref={triggerRef}
          id={triggerId}
          type="button"
          className={styles.splitTrigger}
          data-tour="dashboard-wall-actions"
          aria-label="More create actions"
          aria-haspopup="menu"
          aria-expanded={open}
          disabled={creating}
          onClick={() => {
            if (open) closeMenu();
            else setOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              openAndFocusFirst();
            } else if (event.key === "Escape" && open) {
              event.preventDefault();
              closeMenu();
            }
          }}
        >
          <ChevronDown size={15} aria-hidden="true" />
        </button>
      </div>
      {open && (
        <>
          <div
            ref={menuRef}
            role="menu"
            aria-labelledby={triggerId}
            className={styles.splitMenu}
            onKeyDown={handleMenuKeyDown}
          >
            <button
              ref={previewBtnRef}
              type="button"
              role="menuitem"
              data-previewing={hoverVisible || undefined}
              onPointerEnter={enterHover}
              onPointerLeave={leaveHover}
              onClick={() => {
                closeMenu();
                onPreviewWall();
              }}
            >
              <Eye size={15} aria-hidden="true" />
              <span>Preview wall</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                closeMenu();
                onCopyWallLink();
                triggerRef.current?.focus();
              }}
            >
              <Link2 size={15} aria-hidden="true" />
              <span>Copy link</span>
            </button>
            <a
              role="menuitem"
              href={wallPath(handle)}
              target="_blank"
              rel="noreferrer"
              onClick={closeMenu}
            >
              <ExternalLink size={15} aria-hidden="true" />
              <span>Open public wall</span>
            </a>
          </div>
          {hoverVisible && (
            <div
              ref={bridgeRef}
              className={styles.wallHoverBridge}
              aria-hidden="true"
              onPointerEnter={enterHover}
              onPointerLeave={leaveHover}
            />
          )}
          {hoverMounted && (
            <section
              ref={hoverCardRef}
              className={styles.wallHoverCard}
              data-open={hoverVisible}
              inert={!hoverVisible}
              aria-hidden={!hoverVisible}
              data-zukx-surface="workspace"
              data-theme={theme}
              data-palette="mono"
              aria-label="Wall preview"
              onPointerEnter={enterHover}
              onPointerLeave={leaveHover}
            >
              <div className={styles.wallHoverHeader}>
                <h2>Wall preview</h2>
                <button
                  type="button"
                  className={styles.iconAction}
                  aria-label="Close wall preview"
                  onClick={() => dismissHover(true)}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
              <WallPreviewBody />
            </section>
          )}
        </>
      )}
    </div>
  );
}
