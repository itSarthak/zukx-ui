"use client";

import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import {
  Archive,
  Ellipsis,
  Eye,
  GlobeLock,
  RotateCcw,
  Star,
  Trash2,
  Upload,
} from "lucide-react";
import Link from "next/link";
import { Spinner } from "@/shared/ui/loading/LoadingPrimitives";
import type { PostSummary } from "./posts";
import styles from "./posts.module.css";
import "./posts-motion.css";

export type RowAction =
  | "feature"
  | "unpublish"
  | "archive"
  | "restore"
  | "open-publish"
  | "open-readonly";

export function PostRow({
  post,
  menuOpen,
  deleting,
  busy,
  onToggleMenu,
  onCloseMenu,
  onAction,
  onDelete,
  onOpen,
}: {
  post: PostSummary;
  menuOpen: boolean;
  deleting: boolean;
  busy: boolean;
  onToggleMenu: () => void;
  onCloseMenu: () => void;
  onAction: (action: RowAction) => void;
  onDelete: () => void;
  onOpen: (path: string) => void;
}) {
  const displayTitle = post.title || "Untitled post";
  const menuContainer = useRef<HTMLDivElement>(null);
  const menuTrigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    function handleOutside(event: PointerEvent) {
      if (!menuContainer.current?.contains(event.target as Node)) {
        onCloseMenu();
      }
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseMenu();
        menuTrigger.current?.focus();
      }
    }
    document.addEventListener("pointerdown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("pointerdown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [menuOpen, onCloseMenu]);

  const updatedLabel = new Date(post.updatedAt).toLocaleString();

  return (
    <motion.li
      layout
      className={styles.row}
      data-zukx-post-row=""
      data-post-id={post.id}
      data-busy={busy ? "true" : undefined}
      data-deleting={deleting ? "true" : undefined}
      title={updatedLabel}
    >
      <div className={styles.titleCell}>
        <Link href={"/posts/" + post.id} className={styles.titleLink}>
          {displayTitle}
        </Link>
        {post.featuredPosition !== null && (
          <Star
            size={16}
            className={styles.featuredStar}
            aria-label={"Featured at position " + post.featuredPosition}
          />
        )}
      </div>
      <span className={styles.status} data-state={post.status}>
        {post.status}
      </span>
      <div className={styles.rowActions}>
        <div className={styles.menuAnchor} ref={menuContainer}>
          <button
            ref={menuTrigger}
            type="button"
            className={styles.iconAction}
            aria-label={"Actions for " + displayTitle}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            disabled={busy || deleting}
            aria-busy={busy || undefined}
            onClick={onToggleMenu}
          >
            {busy ? <Spinner size={15} /> : <Ellipsis size={16} />}
          </button>
          {menuOpen && (
            <div
              role="menu"
              aria-label={"Post actions for " + displayTitle}
              className={styles.rowMenu}
            >
              {post.status === "published" && (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onCloseMenu();
                      onAction("feature");
                    }}
                  >
                    <span className={styles.menuIcon} aria-hidden="true">
                      <Star size={14} />
                    </span>
                    {post.featuredPosition === null
                      ? "Feature on wall"
                      : "Change featured slot"}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    data-tone="warning"
                    onClick={() => {
                      onCloseMenu();
                      onAction("unpublish");
                    }}
                  >
                    <span className={styles.menuIcon} aria-hidden="true">
                      <GlobeLock size={14} />
                    </span>
                    Unpublish
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    data-tone="warning"
                    onClick={() => {
                      onCloseMenu();
                      onAction("archive");
                    }}
                  >
                    <span className={styles.menuIcon} aria-hidden="true">
                      <Archive size={14} />
                    </span>
                    Archive
                  </button>
                </>
              )}
              {post.status === "draft" && (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onCloseMenu();
                      onOpen("/posts/" + post.id + "?publish=1");
                    }}
                  >
                    <span className={styles.menuIcon} aria-hidden="true">
                      <Upload size={14} />
                    </span>
                    Open in Canvas to publish
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    data-tone="warning"
                    onClick={() => {
                      onCloseMenu();
                      onAction("archive");
                    }}
                  >
                    <span className={styles.menuIcon} aria-hidden="true">
                      <Archive size={14} />
                    </span>
                    Archive
                  </button>
                </>
              )}
              {post.status === "archived" && (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onCloseMenu();
                      onOpen("/posts/" + post.id);
                    }}
                  >
                    <span className={styles.menuIcon} aria-hidden="true">
                      <Eye size={14} />
                    </span>
                    Open read-only
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onCloseMenu();
                      onAction("restore");
                    }}
                  >
                    <span className={styles.menuIcon} aria-hidden="true">
                      <RotateCcw size={14} />
                    </span>
                    Restore to draft
                  </button>
                </>
              )}
            </div>
          )}
        </div>
        <button
          type="button"
          className={styles.deleteButton}
          title="Delete post"
          aria-label={"Delete " + displayTitle}
          disabled={busy || deleting}
          onClick={onDelete}
        >
          <Trash2 size={16} />
        </button>
      </div>
    </motion.li>
  );
}
