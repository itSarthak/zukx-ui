"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
} from "react";
import {
  EngagementApiError,
  engagementApi,
  type NotificationItem,
  type NotificationPage,
} from "../api/client";
import { relativeTime } from "../comment-time";
import { Heart, MessageCircle, Reply } from "lucide-react";
import { notificationParts } from "../notification-text";
import {
  BusyButtonContent,
  ColdStartHint,
  Skeleton,
  Spinner,
} from "@/shared/ui/loading/LoadingPrimitives";
import { ProfileAvatar } from "./ProfileAvatar";
import styles from "./notifications.module.css";

type AvailableItem = Extract<NotificationItem, { available: true }>;

type Tab = "unread" | "all";
const TABS: Tab[] = ["unread", "all"];

/** The slice of the live store the inbox needs, so it can be driven by a test double. */
export type InboxStore = {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => { unread: number | null; listVersion: number };
  setUnread: (unread: number) => void;
};

type Status = "loading" | "ready" | "error";

/** Placeholder rows shaped like real notifications, so the list does not jump when it arrives. */
function InboxSkeleton() {
  return (
    <div role="status" aria-label="Loading notifications">
      <ul className={styles.items} aria-hidden="true">
        {[0, 1, 2, 3].map((row) => (
          <li key={row} className={styles.row}>
            <div className={styles.skeletonItem}>
              <Skeleton width={32} height={32} radius="50%" />
              <span className={styles.body}>
                <Skeleton width={`${92 - (row % 2) * 22}%`} height={13} />
                <Skeleton width={`${64 - (row % 3) * 10}%`} height={12} />
                <Skeleton width="22%" height={10} />
              </span>
            </div>
          </li>
        ))}
      </ul>
      <ColdStartHint active />
    </div>
  );
}

/** The small action badge on the avatar: a heart for likes, a bubble for comments, an arrow for replies. */
function ActionIcon({ kind }: { kind: AvailableItem["kind"] }) {
  const Icon =
    kind === "comment_reply"
      ? Reply
      : kind === "post_comment"
        ? MessageCircle
        : Heart;
  return (
    <span className={styles.action} data-action={kind} aria-hidden="true">
      <Icon size={10} strokeWidth={2.5} />
    </span>
  );
}

/**
 * The inbox: Unread and All tabs, one-click open, and a bounded Mark all as read. Loading and
 * reloading never change read state; only selecting an item or the explicit button does.
 */
export function NotificationsPanel({
  store,
  onNavigate,
}: {
  store: InboxStore;
  onNavigate: (url: string) => void;
}) {
  const { listVersion } = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getSnapshot,
  );
  const [tab, setTab] = useState<Tab>("unread");
  const [status, setStatus] = useState<Status>("loading");
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [counts, setCounts] = useState({ unread: 0, all: 0 });
  const [cursor, setCursor] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false);
  // Until the first page arrives the tab counts are unknown, not zero.
  const [countsReady, setCountsReady] = useState(false);
  // The notification being opened: marking it read happens before we navigate.
  const [opening, setOpening] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  // Bumped whenever the list is replaced, so a page still in flight for the old list is dropped.
  const generation = useRef(0);
  const listRef = useRef<HTMLDivElement | null>(null);
  const sentinel = useRef<HTMLDivElement | null>(null);
  // The boundary issued with the first page; a live reload keeps it so newer items stay unread.
  const boundary = useRef<string | null>(null);
  const loadedTab = useRef<Tab | null>(null);
  const tabButtons = useRef<Record<Tab, HTMLButtonElement | null>>({
    unread: null,
    all: null,
  });

  useEffect(() => {
    const controller = new AbortController();
    const fresh = loadedTab.current !== tab || boundary.current === null;
    loadedTab.current = tab;
    generation.current += 1;
    engagementApi
      .notifications({ unread: tab === "unread" }, controller.signal)
      .then((page) => {
        if (fresh) boundary.current = page.markAllThrough;
        setItems(page.items);
        setCounts(page.counts);
        setCountsReady(true);
        setCursor(page.nextCursor);
        setMoreFailed(false);
        setLoadingMore(false);
        setStatus("ready");
        store.setUnread(page.counts.unread);
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus("error");
      });
    return () => controller.abort();
  }, [tab, listVersion, reload, store]);

  function selectTab(next: Tab, focus = false) {
    if (next === tab) return;
    setTab(next);
    setStatus("loading");
    setMessage("");
    boundary.current = null;
    if (focus) requestAnimationFrame(() => tabButtons.current[next]?.focus());
  }

  function onTabKey(event: KeyboardEvent<HTMLButtonElement>) {
    const index = TABS.indexOf(tab);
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
    selectTab(target, true);
  }

  const loadMore = useCallback(async () => {
    if (!cursor || loadingMore) return;
    const mine = generation.current;
    setLoadingMore(true);
    setMoreFailed(false);
    try {
      const page: NotificationPage = await engagementApi.notifications({
        unread: tab === "unread",
        cursor,
      });
      if (mine !== generation.current) return;
      setItems((current) => [...current, ...page.items]);
      setCursor(page.nextCursor);
    } catch {
      if (mine === generation.current) setMoreFailed(true);
    } finally {
      if (mine === generation.current) setLoadingMore(false);
    }
  }, [cursor, loadingMore, tab]);

  // Reaching the bottom of the list loads the next page. The observer is rebuilt after each page,
  // so a short page that leaves the bottom still in view keeps loading. Where IntersectionObserver
  // is missing, or after a failure, the visible button below takes over.
  const autoLoad = typeof IntersectionObserver !== "undefined";
  useEffect(() => {
    const target = sentinel.current;
    if (!autoLoad || !target || !cursor || loadingMore || moreFailed) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void loadMore();
      },
      { root: listRef.current, rootMargin: "0px 0px 64px 0px" },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [autoLoad, cursor, loadingMore, moreFailed, loadMore]);

  const open = useCallback(
    async (item: NotificationItem) => {
      if (opening) return;
      setMessage("");
      setOpening(item.id);
      try {
        const result = await engagementApi.markRead(item.id);
        if (!item.read) {
          setItems((current) =>
            current.map((entry) =>
              entry.id === item.id ? { ...entry, read: true } : entry,
            ),
          );
          setCounts((current) => {
            const unread = Math.max(0, current.unread - 1);
            store.setUnread(unread);
            return { ...current, unread };
          });
        }
        if (result.targetUrl) onNavigate(result.targetUrl);
      } catch {
        setMessage("We couldn't open that notification. Try again.");
      } finally {
        setOpening(null);
      }
    },
    [onNavigate, opening, store],
  );

  async function markAll() {
    const through = boundary.current;
    if (!through || busy) return;
    setBusy(true);
    setMessage("");
    try {
      const result = await engagementApi.markAllRead(through);
      store.setUnread(result.unread);
      boundary.current = null;
      setReload((value) => value + 1);
    } catch (failure) {
      if (failure instanceof EngagementApiError && failure.status === 422) {
        setMessage("Your inbox changed. We reloaded it — try again.");
        boundary.current = null;
        setReload((value) => value + 1);
      } else {
        setMessage("We couldn't mark everything as read. Try again.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.panel}>
      <div
        className={styles.tabs}
        role="tablist"
        aria-label="Notification filter"
      >
        {TABS.map((key) => (
          <button
            key={key}
            ref={(element) => {
              tabButtons.current[key] = element;
            }}
            id={`notifications-tab-${key}`}
            type="button"
            role="tab"
            className={styles.tab}
            aria-selected={tab === key}
            aria-controls="notifications-list"
            tabIndex={tab === key ? 0 : -1}
            onClick={() => selectTab(key)}
            onKeyDown={onTabKey}
          >
            {key === "unread" ? "Unread" : "All"}{" "}
            <span className={styles.count}>
              {countsReady ? (
                counts[key]
              ) : (
                <Skeleton
                  width={12}
                  height={10}
                  style={{ display: "inline-block", verticalAlign: "middle" }}
                />
              )}
            </span>
          </button>
        ))}
        {counts.unread > 0 && (
          <button
            type="button"
            className={styles.markAll}
            disabled={busy || status !== "ready"}
            onClick={() => void markAll()}
          >
            <BusyButtonContent
              busy={busy}
              idle="Mark all as read"
              busyLabel="Marking…"
              spinnerSize={11}
            />
          </button>
        )}
      </div>

      {message && (
        <p className={styles.alert} role="alert">
          {message}
        </p>
      )}

      <div
        ref={listRef}
        id="notifications-list"
        role="tabpanel"
        aria-labelledby={`notifications-tab-${tab}`}
        className={styles.list}
      >
        {status === "loading" && <InboxSkeleton />}
        {status === "error" && (
          <div className={styles.empty}>
            <p role="alert">We couldn&apos;t load your notifications.</p>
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
          <p className={styles.empty}>
            {tab === "unread"
              ? "You're all caught up."
              : "No notifications yet."}
          </p>
        )}
        {status === "ready" && items.length > 0 && (
          <ul className={styles.items}>
            {items.map((item) => (
              <li
                key={item.id}
                className={styles.row}
                data-read={item.read || undefined}
                data-opening={opening === item.id || undefined}
              >
                <button
                  type="button"
                  className={styles.item}
                  aria-busy={opening === item.id || undefined}
                  disabled={opening !== null}
                  onClick={() => void open(item)}
                >
                  {item.available ? (
                    <>
                      <span className={styles.avatarWrap}>
                        <ProfileAvatar
                          className={styles.avatar}
                          name={item.actor.displayName}
                          tone={item.actor.avatarTone}
                          assetId={item.actor.avatarAssetId}
                          seed={item.actor.avatarSeed}
                          size={32}
                        />
                        <ActionIcon kind={item.kind} />
                      </span>
                      <span className={styles.body}>
                        <span className={styles.summary}>
                          {notificationParts(item).map((part, index) =>
                            part.strong ? (
                              <strong key={index}>{part.text}</strong>
                            ) : (
                              part.text
                            ),
                          )}
                        </span>
                        {item.excerpt && (
                          <span className={styles.excerpt}>{item.excerpt}</span>
                        )}
                        <time className={styles.time} dateTime={item.createdAt}>
                          {relativeTime(item.createdAt)}
                        </time>
                      </span>
                    </>
                  ) : (
                    <>
                      <span className={styles.avatar} aria-hidden="true">
                        ?
                      </span>
                      <span className={styles.body}>
                        <span className={styles.summary}>
                          This notification is no longer available.
                        </span>
                        <time className={styles.time} dateTime={item.createdAt}>
                          {relativeTime(item.createdAt)}
                        </time>
                      </span>
                    </>
                  )}
                  {opening === item.id ? (
                    <Spinner size={12} className={styles.opening} />
                  ) : (
                    !item.read && (
                      <span
                        className={styles.dot}
                        role="img"
                        aria-label="Unread"
                      />
                    )
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
        {status === "ready" && cursor && (
          <div ref={sentinel} className={styles.more}>
            {autoLoad && !moreFailed ? (
              <Spinner size={16} label="Loading more notifications" />
            ) : (
              <>
                {moreFailed && (
                  <p className={styles.alert} role="alert">
                    We couldn&apos;t load more notifications.
                  </p>
                )}
                <button
                  type="button"
                  className={styles.link}
                  disabled={loadingMore}
                  onClick={() => void loadMore()}
                >
                  {moreFailed ? "Try again" : "Load more"}
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
