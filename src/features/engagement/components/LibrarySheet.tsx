"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { ArrowLeft, X } from "lucide-react";
import { useLibrary, type LibraryView } from "../state/library";
import { BookmarksTabPanel } from "./BookmarksTabPanel";
import { NotificationsPanel } from "./NotificationsPanel";
import { defaultNavigate } from "./NotificationBell";
import styles from "./LibrarySheet.module.css";

const TITLES: Record<LibraryView, string> = {
  bookmarks: "Bookmarks",
  inbox: "Inbox",
};

/** The article, hidden (not unmounted) while a phone shows Bookmarks or Inbox in its place. */
export function LibraryArticle({ children }: { children: ReactNode }) {
  const library = useLibrary();
  const replaced = Boolean(library?.view && library.phone);
  return (
    <div data-reader-article hidden={replaced || undefined}>
      {children}
    </div>
  );
}

/** Bookmarks or the full inbox: a dot-grid sheet on laptops, the whole view on phones. */
export function LibrarySheet() {
  const library = useLibrary();
  const heading = useRef<HTMLHeadingElement>(null);
  const view = library?.view ?? null;
  const store = library?.store;

  useEffect(() => {
    if (view !== "inbox" || !store) return;
    store.openInbox();
    return () => store.closeInbox();
  }, [view, store]);

  useEffect(() => {
    if (view) heading.current?.focus();
  }, [view]);

  if (!library || !view) return null;
  const { phone, close } = library;
  const title = TITLES[view];

  const content =
    view === "bookmarks" ? (
      <BookmarksTabPanel />
    ) : (
      <NotificationsPanel
        store={library.store}
        onNavigate={(url) => {
          close();
          // Let the article come back before moving to a comment inside it.
          requestAnimationFrame(() => defaultNavigate(url));
        }}
      />
    );

  const header = (
    <header className={styles.header}>
      {phone && (
        <button
          type="button"
          className={styles.back}
          aria-label="Back to article"
          title="Back to article"
          onClick={close}
        >
          <ArrowLeft size={18} aria-hidden="true" />
        </button>
      )}
      <h2 ref={heading} tabIndex={-1} className={styles.title}>
        {title}
      </h2>
      {!phone && (
        <button
          type="button"
          className={styles.close}
          aria-label="Close"
          onClick={close}
        >
          <X size={16} aria-hidden="true" />
        </button>
      )}
    </header>
  );

  if (phone) {
    return (
      <section
        className={styles.view}
        role="region"
        aria-label={title}
        data-surface="dot-grid"
      >
        {header}
        {content}
      </section>
    );
  }
  return (
    <div className={styles.scrim} onPointerDown={close}>
      <div
        className={styles.sheet}
        role="dialog"
        aria-label={title}
        data-surface="dot-grid"
        onPointerDown={(event) => event.stopPropagation()}
      >
        {header}
        {content}
      </div>
    </div>
  );
}
