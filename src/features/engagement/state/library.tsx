"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  createBrowserLiveStore,
  type NotificationLiveStore,
} from "./notification-live-store";

export type LibraryView = "bookmarks" | "inbox";

/** Mirrors `--zukx-breakpoint-reader-mobile`; media queries cannot read custom properties. */
const PHONE_QUERY = "(max-width: 640px)";

function subscribePhone(listener: () => void) {
  if (typeof window.matchMedia !== "function") return () => {};
  const query = window.matchMedia(PHONE_QUERY);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}
const isPhone = () =>
  typeof window.matchMedia === "function" &&
  window.matchMedia(PHONE_QUERY).matches;

type Library = {
  view: LibraryView | null;
  phone: boolean;
  store: NotificationLiveStore;
  open: (view: LibraryView, opener?: HTMLElement | null) => void;
  close: () => void;
};

const LibraryContext = createContext<Library | null>(null);

/** Null outside a reader shell, where the bell falls back to its own popover. */
export function useLibrary(): Library | null {
  return useContext(LibraryContext);
}

/**
 * Which saved/inbox surface is showing. Laptops get a sheet over the page; phones swap the
 * article out for the view and put it back at the same scroll position. No bottom navigation.
 */
export function LibraryProvider({ children }: { children: ReactNode }) {
  const [view, setView] = useState<LibraryView | null>(null);
  const [store] = useState(() => createBrowserLiveStore());
  const phone = useSyncExternalStore(subscribePhone, isPhone, () => false);
  const opener = useRef<HTMLElement | null>(null);
  const scroll = useRef(0);
  const replacing = view !== null && phone;
  const wasReplacing = useRef(false);

  const open = useCallback(
    (next: LibraryView, from?: HTMLElement | null) => {
      if (!replacing && from !== undefined) opener.current = from;
      else if (!replacing) opener.current = null;
      if (!replacing && isPhone()) scroll.current = window.scrollY;
      setView(next);
    },
    [replacing],
  );

  const close = useCallback(() => {
    setView(null);
    const target = opener.current;
    opener.current = null;
    if (target?.isConnected) target.focus();
  }, []);

  // Swap the article out at the top, and put the reader back where they were.
  useEffect(() => {
    if (replacing && !wasReplacing.current) {
      window.scrollTo({ top: 0, behavior: "instant" });
    } else if (!replacing && wasReplacing.current) {
      window.scrollTo({ top: scroll.current, behavior: "instant" });
    }
    wasReplacing.current = replacing;
  }, [replacing]);

  useEffect(() => {
    if (!view) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [view, close]);

  const value = useMemo(
    () => ({ view, phone, store, open, close }),
    [view, phone, store, open, close],
  );
  return (
    <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>
  );
}
