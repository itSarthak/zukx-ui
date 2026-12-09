"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { toast } from "sonner";
import {
  engagementApi,
  type BookmarkFilter,
  type BookmarkItem,
} from "../api/client";
import { relativeTime } from "../comment-time";
import styles from "./bookmarks.module.css";

const TABS: { key: BookmarkFilter; label: string }[] = [
  { key: "all", label: "All Saved" },
  { key: "available", label: "Available" },
  { key: "unavailable", label: "Unavailable" },
];

const EMPTY: Record<BookmarkFilter, string> = {
  all: "Nothing saved yet. Use Save on an article to keep it here.",
  available: "No available articles saved.",
  unavailable: "Nothing is unavailable.",
};

type Counts = { all: number; available: number; unavailable: number };
type Status = "loading" | "ready" | "error";

/** The reader's private saved list, with tabs by availability. Unavailable entries are redacted. */
export function BookmarksTabPanel() {
  const [tab, setTab] = useState<BookmarkFilter>("all");
  const [status, setStatus] = useState<Status>("loading");
  const [items, setItems] = useState<BookmarkItem[]>([]);
  const [counts, setCounts] = useState<Counts>({
    all: 0,
    available: 0,
    unavailable: 0,
  });
  const [cursor, setCursor] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false);
  const buttons = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    const controller = new AbortController();
    engagementApi
      .bookmarks({ filter: tab }, controller.signal)
      .then((page) => {
        setItems(page.items);
        setCursor(page.nextCursor);
        if (page.counts) setCounts(page.counts);
        setStatus("ready");
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus("error");
      });
    return () => controller.abort();
  }, [tab, reload]);

  function select(next: BookmarkFilter, focus = false) {
    if (next === tab) return;
    setTab(next);
    setStatus("loading");
    if (focus) requestAnimationFrame(() => buttons.current[next]?.focus());
  }

  function onKey(event: KeyboardEvent<HTMLButtonElement>) {
    const index = TABS.findIndex((entry) => entry.key === tab);
    const target =
      event.key === "ArrowRight"
        ? TABS[(index + 1) % TABS.length]
        : event.key === "ArrowLeft"
          ? TABS[(index + TABS.length - 1) % TABS.length]
          : event.key === "Home"
            ? TABS[0]
            : event.key === "End"
              ? TABS[TABS.length - 1]
              : null;
    if (!target) return;
    event.preventDefault();
    select(target.key, true);
  }

  async function loadMore() {
    if (!cursor || busy) return;
    setBusy(true);
    try {
      const page = await engagementApi.bookmarks({ filter: tab, cursor });
      setItems((current) => [...current, ...page.items]);
      setCursor(page.nextCursor);
    } catch {
      toast.error("We couldn't load more bookmarks.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(item: BookmarkItem) {
    try {
      await engagementApi.unbookmark(item.postId);
      setItems((current) =>
        current.filter((entry) => entry.postId !== item.postId),
      );
      setCounts((current) => ({
        all: Math.max(0, current.all - 1),
        available: Math.max(0, current.available - (item.available ? 1 : 0)),
        unavailable: Math.max(
          0,
          current.unavailable - (item.available ? 0 : 1),
        ),
      }));
    } catch {
      toast.error("We couldn't remove that bookmark. Try again.");
    }
  }

  return (
    <div className={styles.panel}>
      <div className={styles.tabs} role="tablist" aria-label="Bookmarks">
        {TABS.map(({ key, label }) => (
          <button
            key={key}
            ref={(element) => {
              buttons.current[key] = element;
            }}
            id={`bookmarks-tab-${key}`}
            type="button"
            role="tab"
            className={styles.tab}
            aria-selected={tab === key}
            aria-controls="bookmarks-list"
            tabIndex={tab === key ? 0 : -1}
            onClick={() => select(key)}
            onKeyDown={onKey}
          >
            {label} <span className={styles.count}>{counts[key]}</span>
          </button>
        ))}
      </div>

      <div
        id="bookmarks-list"
        role="tabpanel"
        aria-labelledby={`bookmarks-tab-${tab}`}
        className={styles.list}
      >
        {status === "loading" && (
          <p className={styles.empty} role="status">
            Loading…
          </p>
        )}
        {status === "error" && (
          <div className={styles.empty}>
            <p role="alert">We couldn&apos;t load your bookmarks.</p>
            <button
              type="button"
              className={styles.link}
              onClick={() => {
                setStatus("loading");
                setReload((value) => value + 1);
              }}
            >
              Try again
            </button>
          </div>
        )}
        {status === "ready" && items.length === 0 && (
          <p className={styles.empty}>{EMPTY[tab]}</p>
        )}
        {status === "ready" && items.length > 0 && (
          <ul className={styles.items}>
            {items.map((item) => (
              <li
                key={item.postId}
                className={styles.card}
                data-unavailable={!item.available || undefined}
              >
                {item.available ? (
                  <div className={styles.text}>
                    <a className={styles.title} href={item.url}>
                      {item.title}
                    </a>
                    <span className={styles.meta}>
                      {item.authorName} · saved {relativeTime(item.savedAt)}
                    </span>
                    <span className={styles.summary}>{item.summary}</span>
                  </div>
                ) : (
                  <div className={styles.text}>
                    <span className={styles.title}>Unavailable article</span>
                    <span className={styles.meta}>
                      This article isn&apos;t public right now · saved{" "}
                      {relativeTime(item.savedAt)}
                    </span>
                  </div>
                )}
                <button
                  type="button"
                  className={styles.remove}
                  onClick={() => void remove(item)}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
        {status === "ready" && cursor && (
          <button
            type="button"
            className={styles.link}
            disabled={busy}
            onClick={() => void loadMore()}
          >
            Load more
          </button>
        )}
      </div>
    </div>
  );
}
