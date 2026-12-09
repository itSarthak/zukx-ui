// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  createNotificationLiveStore,
  type ConnectArgs,
  type LiveEvent,
} from "@/features/engagement/state/notification-live-store";

const topic = "notifications:ba6036ee-a23d-4409-8d0c-ac5806e8365f";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-09T10:00:00Z"));
});
afterEach(() => vi.useRealTimers());

function setup(options: { configured?: boolean; unread?: number } = {}) {
  const calls: number[] = [];
  let tokenNumber = 0;
  const api = {
    unreadCount: vi.fn(async () => {
      calls.push(Date.now());
      return { unread: options.unread ?? 3 };
    }),
    realtimeToken: vi.fn(async () => ({
      token: `token-${++tokenNumber}`,
      expiresAt: new Date(Date.now() + 300_000).toISOString(),
      topic,
    })),
  };
  const connection = { close: vi.fn(), setToken: vi.fn() };
  let args!: ConnectArgs;
  const connect = vi.fn(async (given: ConnectArgs) => {
    args = given;
    return connection;
  });
  const store = createNotificationLiveStore({
    api,
    connect,
    configured: options.configured ?? true,
  });
  return {
    store,
    api,
    calls,
    connect,
    connection,
    args: () => args,
    signal: (event: LiveEvent["event"] = "inbox_changed", payload = {}) =>
      args.onEvent({ event, payload }),
  };
}

const flush = () => vi.advanceTimersByTimeAsync(0);

it("loads the unread count and subscribes to the account's private topic on start", async () => {
  const live = setup();
  live.store.start();
  await flush();
  expect(live.api.unreadCount).toHaveBeenCalledTimes(1);
  expect(live.store.getSnapshot().unread).toBe(3);
  expect(live.connect).toHaveBeenCalledTimes(1);
  expect(live.args().topic).toBe(topic);
  expect(live.args().token).toBe("token-1");
  live.args().onStatus("subscribed");
  expect(live.store.getSnapshot().status).toBe("live");
});

it("coalesces a burst of signals into at most one refresh per second", async () => {
  const live = setup();
  live.store.start();
  await flush();
  live.args().onStatus("subscribed");
  await vi.advanceTimersByTimeAsync(1500);
  live.calls.length = 0;

  for (let i = 0; i < 25; i++) live.signal();
  await vi.advanceTimersByTimeAsync(5000);

  expect(live.calls.length).toBeLessThanOrEqual(2);
  expect(live.calls.length).toBeGreaterThanOrEqual(1);
  for (let i = 1; i < live.calls.length; i++) {
    expect(live.calls[i] - live.calls[i - 1]).toBeGreaterThanOrEqual(1000);
  }
});

it("ends a burst with one trailing refresh so the final state is never missed", async () => {
  const live = setup();
  live.store.start();
  await flush();
  await vi.advanceTimersByTimeAsync(2000);
  live.calls.length = 0;
  live.signal();
  await flush();
  live.signal();
  live.signal();
  expect(live.calls).toHaveLength(1);
  await vi.advanceTimersByTimeAsync(1000);
  expect(live.calls).toHaveLength(2);
  await vi.advanceTimersByTimeAsync(5000);
  expect(live.calls).toHaveLength(2);
});

it("refreshes when the connection is restored after dropping", async () => {
  const live = setup();
  live.store.start();
  await flush();
  live.args().onStatus("subscribed");
  await vi.advanceTimersByTimeAsync(2000);
  live.args().onStatus("down");
  expect(live.store.getSnapshot().status).toBe("down");
  const before = live.calls.length;
  live.args().onStatus("subscribed");
  await flush();
  expect(live.calls.length).toBe(before + 1);
  expect(live.store.getSnapshot().status).toBe("live");
});

it("refreshes when the inbox opens and tells an open inbox to reload", async () => {
  const live = setup();
  live.store.start();
  await flush();
  await vi.advanceTimersByTimeAsync(2000);
  const before = live.calls.length;
  const version = live.store.getSnapshot().listVersion;
  live.store.openInbox();
  await flush();
  expect(live.store.getSnapshot().inboxOpen).toBe(true);
  expect(live.calls.length).toBe(before + 1);
  expect(live.store.getSnapshot().listVersion).toBeGreaterThan(version);
  live.store.closeInbox();
  expect(live.store.getSnapshot().inboxOpen).toBe(false);
});

it("refreshes when the tab becomes visible, not when it hides", async () => {
  const live = setup();
  live.store.start();
  await flush();
  await vi.advanceTimersByTimeAsync(2000);
  const before = live.calls.length;
  vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
  document.dispatchEvent(new Event("visibilitychange"));
  await vi.advanceTimersByTimeAsync(1500);
  expect(live.calls.length).toBe(before);
  vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
  document.dispatchEvent(new Event("visibilitychange"));
  await flush();
  expect(live.calls.length).toBe(before + 1);
});

it("refreshes the token before it expires and hands it to the open connection", async () => {
  const live = setup();
  live.store.start();
  await flush();
  expect(live.api.realtimeToken).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(269_000);
  expect(live.api.realtimeToken).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(2000);
  expect(live.api.realtimeToken).toHaveBeenCalledTimes(2);
  expect(live.connection.setToken).toHaveBeenCalledWith("token-2");
  await vi.advanceTimersByTimeAsync(270_000);
  expect(live.connection.setToken).toHaveBeenCalledWith("token-3");
});

it("retries a failed token refresh instead of going silent", async () => {
  const live = setup();
  live.store.start();
  await flush();
  live.api.realtimeToken.mockRejectedValueOnce(new Error("offline"));
  await vi.advanceTimersByTimeAsync(271_000);
  expect(live.connection.setToken).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(20_000);
  expect(live.connection.setToken).toHaveBeenCalledWith(
    expect.stringMatching(/^token-/),
  );
});

it("unsubscribes and goes quiet on stop (sign-out)", async () => {
  const live = setup();
  live.store.start();
  await flush();
  live.args().onStatus("subscribed");
  live.store.stop();
  expect(live.connection.close).toHaveBeenCalledTimes(1);
  expect(live.store.getSnapshot().status).toBe("off");
  const before = live.calls.length;
  const tokens = live.api.realtimeToken.mock.calls.length;
  live.signal();
  document.dispatchEvent(new Event("visibilitychange"));
  await vi.advanceTimersByTimeAsync(600_000);
  expect(live.calls.length).toBe(before);
  expect(live.api.realtimeToken.mock.calls.length).toBe(tokens);
});

it("never opens a connection after stop, and closes one that was already opening", async () => {
  const early = setup();
  early.store.start();
  early.store.stop();
  await flush();
  expect(early.connect).not.toHaveBeenCalled();

  const late = setup();
  let finish!: (value: typeof late.connection) => void;
  late.connect.mockImplementationOnce(
    () => new Promise((resolve) => (finish = resolve)),
  );
  late.store.start();
  await flush();
  late.store.stop();
  finish(late.connection);
  await flush();
  expect(late.connection.close).toHaveBeenCalledTimes(1);
});

it("still serves the badge when live delivery is not configured", async () => {
  const live = setup({ configured: false });
  live.store.start();
  await flush();
  expect(live.api.realtimeToken).not.toHaveBeenCalled();
  expect(live.connect).not.toHaveBeenCalled();
  expect(live.store.getSnapshot().unread).toBe(3);
  expect(live.store.getSnapshot().status).toBe("off");
  await vi.advanceTimersByTimeAsync(2000);
  live.store.openInbox();
  await flush();
  expect(live.api.unreadCount).toHaveBeenCalledTimes(2);
});

it("keeps the last count when a refresh fails", async () => {
  const live = setup({ unread: 4 });
  live.store.start();
  await flush();
  await vi.advanceTimersByTimeAsync(2000);
  live.api.unreadCount.mockRejectedValueOnce(new Error("offline"));
  live.store.openInbox();
  await flush();
  expect(live.store.getSnapshot().unread).toBe(4);
});

it("forwards inbox and like events to listeners and stops after unsubscribing", async () => {
  const live = setup();
  const seen: LiveEvent[] = [];
  const off = live.store.onEvent((event) => seen.push(event));
  live.store.start();
  await flush();
  live.signal("activity_like", { postId: "p" });
  live.signal("inbox_changed", { notificationId: "n" });
  expect(seen.map((event) => event.event)).toEqual([
    "activity_like",
    "inbox_changed",
  ]);
  off();
  live.signal("activity_like", { postId: "q" });
  expect(seen).toHaveLength(2);
});

it("lets the panel adjust the count after reading without a round trip", async () => {
  const live = setup({ unread: 5 });
  live.store.start();
  await flush();
  live.store.setUnread(2);
  expect(live.store.getSnapshot().unread).toBe(2);
});

it("notifies subscribers of snapshot changes with a stable snapshot between changes", async () => {
  const live = setup();
  const listener = vi.fn();
  live.store.subscribe(listener);
  const first = live.store.getSnapshot();
  expect(live.store.getSnapshot()).toBe(first);
  live.store.start();
  await flush();
  expect(listener).toHaveBeenCalled();
  expect(live.store.getSnapshot()).not.toBe(first);
});
