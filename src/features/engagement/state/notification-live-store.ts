import { engagementApi, type RealtimeToken } from "../api/client";

/**
 * The reader's live inbox state: the unread badge, whether live delivery is working, and a
 * counter that tells an open inbox to reload. Live delivery is only a nudge; the count always
 * comes from the server, so a lost signal never leaves the badge wrong for long.
 */

export type LiveStatus = "off" | "connecting" | "live" | "down";

export type LiveSnapshot = {
  unread: number | null;
  /** Bumped after each refresh so an open inbox can reload its list. */
  listVersion: number;
  status: LiveStatus;
  inboxOpen: boolean;
};

export type LiveEvent = {
  event: "inbox_changed" | "activity_like";
  payload: Record<string, unknown>;
};

export type LiveConnection = { close(): void; setToken(token: string): void };

export type ConnectArgs = {
  topic: string;
  token: string;
  onEvent: (event: LiveEvent) => void;
  onStatus: (status: "subscribed" | "down") => void;
};

export type LiveDeps = {
  api: {
    unreadCount: () => Promise<{ unread: number }>;
    realtimeToken: () => Promise<RealtimeToken>;
  };
  connect: (args: ConnectArgs) => Promise<LiveConnection | null>;
  /** False when no Realtime project is configured; the badge then updates by polling triggers. */
  configured?: boolean;
};

export type NotificationLiveStore = ReturnType<
  typeof createNotificationLiveStore
>;

const REFRESH_INTERVAL_MS = 1000;
const TOKEN_MARGIN_MS = 30_000;
const RETRY_MS = 15_000;

export function createNotificationLiveStore(deps: LiveDeps) {
  const configured = deps.configured ?? true;
  let snapshot: LiveSnapshot = {
    unread: null,
    listVersion: 0,
    status: "off",
    inboxOpen: false,
  };
  const listeners = new Set<() => void>();
  const eventListeners = new Set<(event: LiveEvent) => void>();

  let running = false;
  let connection: LiveConnection | null = null;
  let lastRefreshAt = Number.NEGATIVE_INFINITY;
  let trailing: ReturnType<typeof setTimeout> | undefined;
  let tokenTimer: ReturnType<typeof setTimeout> | undefined;
  let connectTimer: ReturnType<typeof setTimeout> | undefined;

  function update(patch: Partial<LiveSnapshot>) {
    snapshot = { ...snapshot, ...patch };
    listeners.forEach((listener) => listener());
  }

  async function refreshNow() {
    lastRefreshAt = Date.now();
    try {
      const { unread } = await deps.api.unreadCount();
      if (running) update({ unread, listVersion: snapshot.listVersion + 1 });
    } catch {
      // Keep the last known count; the next trigger tries again.
    }
  }

  /** At most one refresh per second; a burst ends with one trailing refresh. */
  function requestRefresh() {
    if (!running) return;
    const wait = lastRefreshAt + REFRESH_INTERVAL_MS - Date.now();
    if (wait <= 0) {
      void refreshNow();
    } else if (trailing === undefined) {
      trailing = setTimeout(() => {
        trailing = undefined;
        void refreshNow();
      }, wait);
    }
  }

  async function refreshToken() {
    try {
      const next = await deps.api.realtimeToken();
      if (!running) return;
      connection?.setToken(next.token);
      scheduleToken(next.expiresAt);
    } catch {
      if (running) tokenTimer = setTimeout(() => void refreshToken(), RETRY_MS);
    }
  }

  /** Renews the channel token shortly before it expires. */
  function scheduleToken(expiresAt: string) {
    const delay = Math.max(
      1000,
      Date.parse(expiresAt) - Date.now() - TOKEN_MARGIN_MS,
    );
    tokenTimer = setTimeout(() => void refreshToken(), delay);
  }

  async function connect() {
    update({ status: "connecting" });
    try {
      const grant = await deps.api.realtimeToken();
      if (!running) return;
      const opened = await deps.connect({
        topic: grant.topic,
        token: grant.token,
        onEvent: (event) => {
          if (!running) return;
          if (event.event === "inbox_changed") requestRefresh();
          eventListeners.forEach((listener) => listener(event));
        },
        onStatus: (status) => {
          if (!running) return;
          if (status === "subscribed") {
            update({ status: "live" });
            requestRefresh();
          } else {
            update({ status: "down" });
          }
        },
      });
      if (!opened) {
        update({ status: "off" });
        return;
      }
      if (!running) {
        opened.close();
        return;
      }
      connection = opened;
      scheduleToken(grant.expiresAt);
    } catch {
      if (!running) return;
      update({ status: "down" });
      connectTimer = setTimeout(() => void connect(), RETRY_MS);
    }
  }

  function onVisibility() {
    if (document.visibilityState === "visible") requestRefresh();
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => snapshot,
    onEvent(listener: (event: LiveEvent) => void) {
      eventListeners.add(listener);
      return () => {
        eventListeners.delete(listener);
      };
    },

    /** Begins loading the count and, when configured, joining the live channel. */
    start() {
      if (running) return;
      running = true;
      document.addEventListener("visibilitychange", onVisibility);
      requestRefresh();
      if (configured) void connect();
    },

    /** Unsubscribes and releases every timer and listener (sign-out or unmount). */
    stop() {
      running = false;
      document.removeEventListener("visibilitychange", onVisibility);
      clearTimeout(trailing);
      clearTimeout(tokenTimer);
      clearTimeout(connectTimer);
      trailing = tokenTimer = connectTimer = undefined;
      connection?.close();
      connection = null;
      update({ status: "off", inboxOpen: false });
    },

    openInbox() {
      update({ inboxOpen: true });
      requestRefresh();
    },
    closeInbox() {
      update({ inboxOpen: false });
    },
    /** Lets the inbox correct the badge after a read without waiting for a round trip. */
    setUnread(unread: number) {
      update({ unread });
    },
  };
}

/** Browser wiring: the real API client and the Supabase Realtime connection. */
export function createBrowserLiveStore(): NotificationLiveStore {
  return createNotificationLiveStore({
    api: engagementApi,
    configured: Boolean(
      process.env.NEXT_PUBLIC_SUPABASE_URL &&
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    ),
    connect: async (args) => {
      const { connectRealtime } = await import("./realtime-connection");
      return connectRealtime(args);
    },
  });
}
