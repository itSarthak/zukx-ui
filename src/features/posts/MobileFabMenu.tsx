"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ExternalLink, Eye, Link2, Plus } from "lucide-react";
import { Spinner } from "@/shared/ui/loading/LoadingPrimitives";
import { wallPath } from "@/features/reader/reader-links";
import styles from "./posts.module.css";

export function MobileFabMenu({
  creating,
  handle,
  onCreate,
  onPreviewWall,
  onCopyWallLink,
}: {
  creating: boolean;
  handle: string;
  onCreate: () => void;
  onPreviewWall: () => void;
  onCopyWallLink: () => void;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: globalThis.PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className={styles.fabRoot}>
      {open && (
        <div
          className={styles.fabBackdrop}
          aria-hidden="true"
          onClick={() => setOpen(false)}
        />
      )}
      <div
        id={menuId}
        role="menu"
        aria-label="Blog and wall actions"
        className={styles.fabMenu}
        data-open={open}
        aria-hidden={!open}
      >
        <a
          role="menuitem"
          href={wallPath(handle)}
          target="_blank"
          rel="noreferrer"
          tabIndex={open ? 0 : -1}
          className={styles.fabItem}
          style={{ "--fab-index": 3 } as React.CSSProperties}
          onClick={() => setOpen(false)}
        >
          <span className={styles.fabLabel}>Open public wall</span>
          <span className={styles.fabItemIcon}>
            <ExternalLink size={17} aria-hidden="true" />
          </span>
        </a>
        <button
          type="button"
          role="menuitem"
          tabIndex={open ? 0 : -1}
          className={styles.fabItem}
          style={{ "--fab-index": 2 } as React.CSSProperties}
          onClick={() => {
            setOpen(false);
            onCopyWallLink();
          }}
        >
          <span className={styles.fabLabel}>Copy link</span>
          <span className={styles.fabItemIcon}>
            <Link2 size={17} aria-hidden="true" />
          </span>
        </button>
        <button
          type="button"
          role="menuitem"
          tabIndex={open ? 0 : -1}
          className={styles.fabItem}
          style={{ "--fab-index": 1 } as React.CSSProperties}
          onClick={() => {
            setOpen(false);
            onPreviewWall();
          }}
        >
          <span className={styles.fabLabel}>Preview wall</span>
          <span className={styles.fabItemIcon}>
            <Eye size={17} aria-hidden="true" />
          </span>
        </button>
        <button
          type="button"
          role="menuitem"
          disabled={creating}
          aria-busy={creating || undefined}
          tabIndex={open ? 0 : -1}
          className={`${styles.fabItem} ${styles.fabItemPrimary}`}
          style={{ "--fab-index": 0 } as React.CSSProperties}
          onClick={() => {
            setOpen(false);
            onCreate();
          }}
        >
          <span className={styles.fabLabel}>
            {creating ? "Creating…" : "Create blog"}
          </span>
          <span className={styles.fabItemIcon}>
            {creating ? (
              <Spinner size={17} />
            ) : (
              <Plus size={18} aria-hidden="true" />
            )}
          </span>
        </button>
      </div>
      <button
        ref={triggerRef}
        type="button"
        className={styles.fabTrigger}
        aria-label={open ? "Close quick actions" : "Open quick actions"}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        data-open={open}
        onClick={() => setOpen((current) => !current)}
      >
        <Plus size={24} strokeWidth={2.2} aria-hidden="true" />
      </button>
    </div>
  );
}
