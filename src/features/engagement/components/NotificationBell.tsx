"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Bell } from "lucide-react";
import {
  createBrowserLiveStore,
  type NotificationLiveStore,
} from "../state/notification-live-store";
import { useLibrary } from "../state/library";
import { NotificationsPanel } from "./NotificationsPanel";
import styles from "./notifications.module.css";

const HOVER_INTENT_MS = 150;
const LEAVE_GRACE_MS = 250;

type Mode = "closed" | "hover" | "pinned";

function canHover(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(hover: hover) and (pointer: fine)").matches
  );
}

/** Same article: only move to the comment. Otherwise load the article. */
export function defaultNavigate(url: string) {
  const target = new URL(url, window.location.origin);
  if (target.pathname === window.location.pathname) {
    if (window.location.hash === target.hash) {
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    } else {
      window.location.hash = target.hash;
    }
  } else {
    window.location.assign(url);
  }
}

/**
 * The inbox bell for signed-in readers. On hover-capable pointers it opens on hover intent or
 * focus; click and Enter/Space (and touch) toggle it. None of that touches read state.
 */
export function NotificationBell({
  store: given,
  onNavigate = defaultNavigate,
}: {
  store?: NotificationLiveStore;
  onNavigate?: (url: string) => void;
}) {
  const library = useLibrary();
  const [ownStore] = useState(() =>
    given || library ? null : createBrowserLiveStore(),
  );
  const store = (given ?? library?.store ?? ownStore)!;
  const { unread } = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getSnapshot,
  );
  const [mode, setMode] = useState<Mode>("closed");
  const open = mode !== "closed";
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const enterTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const refocusing = useRef(false);
  const dialogId = useId();

  useEffect(() => {
    store.start();
    return () => store.stop();
  }, [store]);

  useEffect(() => {
    if (open) store.openInbox();
    else store.closeInbox();
  }, [open, store]);

  useEffect(
    () => () => {
      clearTimeout(enterTimer.current);
      clearTimeout(leaveTimer.current);
    },
    [],
  );

  const close = useCallback((returnFocus: boolean) => {
    clearTimeout(enterTimer.current);
    clearTimeout(leaveTimer.current);
    setMode("closed");
    if (returnFocus) {
      refocusing.current = true;
      button.current?.focus();
      refocusing.current = false;
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close(true);
    };
    const onPointerDown = (event: Event) => {
      if (!root.current?.contains(event.target as Node)) close(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open, close]);

  // Ring once when the count goes up, never for the first value loaded.
  const [seen, setSeen] = useState<number | null>(null);
  const [ring, setRing] = useState(0);
  if (unread !== seen) {
    setSeen(unread);
    if (seen !== null && (unread ?? 0) > seen) setRing((value) => value + 1);
  }

  const hoverIn = (pointerType: string) => {
    if (pointerType === "touch" || !canHover()) return;
    clearTimeout(leaveTimer.current);
    if (mode !== "closed") return;
    clearTimeout(enterTimer.current);
    enterTimer.current = setTimeout(
      () => setMode((current) => (current === "closed" ? "hover" : current)),
      HOVER_INTENT_MS,
    );
  };
  const hoverOut = (pointerType: string) => {
    if (pointerType === "touch" || !canHover()) return;
    clearTimeout(enterTimer.current);
    clearTimeout(leaveTimer.current);
    leaveTimer.current = setTimeout(
      () => setMode((current) => (current === "hover" ? "closed" : current)),
      LEAVE_GRACE_MS,
    );
  };

  const count = unread ?? 0;
  const label = count > 0 ? `Notifications, ${count} unread` : "Notifications";

  return (
    <div
      ref={root}
      className={styles.bellRoot}
      onBlur={(event) => {
        if (
          mode === "hover" &&
          !root.current?.contains(event.relatedTarget as Node | null)
        ) {
          close(false);
        }
      }}
    >
      <button
        ref={button}
        type="button"
        className={styles.bell}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? dialogId : undefined}
        onPointerEnter={(event) => hoverIn(event.pointerType)}
        onPointerLeave={(event) => hoverOut(event.pointerType)}
        onFocus={() => {
          if (refocusing.current || !canHover()) return;
          setMode((current) => (current === "closed" ? "hover" : current));
        }}
        onClick={() => {
          clearTimeout(enterTimer.current);
          if (library?.phone) {
            // Phones swap the article for the inbox rather than float a popover over it.
            if (library.view === "inbox") library.close();
            else library.open("inbox", button.current);
            return;
          }
          setMode((current) => (current === "pinned" ? "closed" : "pinned"));
        }}
      >
        <span
          key={ring}
          className={styles.bellIcon}
          data-ring={ring > 0 || undefined}
        >
          <Bell size={18} aria-hidden="true" />
        </span>
        {count > 0 && (
          <span className={styles.badge} data-badge aria-hidden="true">
            {count > 9 ? "9+" : count}
          </span>
        )}
      </button>
      {open && (
        <div
          id={dialogId}
          className={styles.popover}
          role="dialog"
          aria-label="Notifications"
          onPointerEnter={(event) => {
            if (event.pointerType !== "touch") clearTimeout(leaveTimer.current);
          }}
          onPointerLeave={(event) => hoverOut(event.pointerType)}
        >
          <NotificationsPanel
            store={store}
            onNavigate={(url) => {
              close(false);
              onNavigate(url);
            }}
          />
          {library && (
            <button
              type="button"
              className={styles.fullInbox}
              onClick={() => {
                close(false);
                library.open("inbox", button.current);
              }}
            >
              Open full inbox
            </button>
          )}
        </div>
      )}
    </div>
  );
}
