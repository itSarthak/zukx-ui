// @vitest-environment jsdom
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AuthorToasts } from "@/features/engagement/components/AuthorToasts";
import {
  createNotificationLiveStore,
  type ConnectArgs,
  type LiveEvent,
} from "@/features/engagement/state/notification-live-store";
import { SettingsDialog } from "@/features/settings/SettingsDialog";

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn() }),
}));

const topic = "notifications:ba6036ee-a23d-4409-8d0c-ac5806e8365f";
const postA = "4d7c386b-809c-440b-b3e4-b45b793d50ae";
const postB = "7c9a0a2e-6f0a-4b9e-b8b7-8f0f5a4c8d11";

type Notif = Record<string, unknown>;
const comment = (id: string, over: Notif = {}) => ({
  id,
  kind: "post_comment",
  actor: { displayName: "Mira", avatarTone: 1 },
  postTitle: "Quiet Tools",
  excerpt: "Nice",
  createdAt: new Date().toISOString(),
  read: false,
  available: true,
  ...over,
});

let inbox: Notif[] = [];
const requests: string[] = [];

beforeEach(() => {
  inbox = [];
  requests.length = 0;
  vi.mocked(toast).mockClear();
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL, init: RequestInit = {}) => {
      const url = new URL(String(input), "http://localhost");
      requests.push((init.method ?? "GET") + " " + url.pathname);
      if (url.pathname === "/api/me/notifications")
        return Promise.resolve(
          Response.json({
            items: inbox,
            nextCursor: null,
            counts: { unread: inbox.length, all: inbox.length },
            markAllThrough: "b.s",
          }),
        );
      if (url.pathname.endsWith("/publication"))
        return Promise.resolve(
          Response.json({
            title: url.pathname.includes(postA)
              ? "Quiet Tools"
              : "Loud Hammers",
          }),
        );
      if (url.pathname.endsWith("/unread-count"))
        return Promise.resolve(Response.json({ unread: inbox.length }));
      return Promise.resolve(Response.json({}));
    }),
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function liveWorld() {
  let args!: ConnectArgs;
  const connection = { close: vi.fn(), setToken: vi.fn() };
  const store = createNotificationLiveStore({
    api: {
      unreadCount: async () => ({ unread: inbox.length }),
      realtimeToken: async () => ({
        token: "t",
        expiresAt: new Date(Date.now() + 300_000).toISOString(),
        topic,
      }),
    },
    connect: async (given) => {
      args = given;
      return connection;
    },
  });
  return {
    store,
    connection,
    emit: (event: LiveEvent["event"], payload: Record<string, unknown>) =>
      act(async () => args.onEvent({ event, payload })),
    status: (value: "subscribed" | "down") =>
      act(async () => args.onStatus(value)),
  };
}

const settle = () =>
  act(async () => void (await new Promise((r) => setTimeout(r, 20))));

it("renders nothing visible and no bell in the workspace", async () => {
  const world = liveWorld();
  const { container } = render(
    <AuthorToasts initialEnabled store={world.store} />,
  );
  await settle();
  expect(container).toBeEmptyDOMElement();
  expect(screen.queryByRole("button", { name: /notifications/i })).toBeNull();
});

it("keeps the Bell out of editor and settings workspace files", () => {
  const roots = [
    "src/features/canvas",
    "src/features/publishing",
    "src/features/settings",
  ];
  const offenders: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (
        /\.(ts|tsx)$/.test(name) &&
        /NotificationBell/.test(readFileSync(path, "utf8"))
      )
        offenders.push(path);
    }
  };
  roots.forEach(walk);
  expect(offenders).toEqual([]);
  expect(readFileSync("src/app/posts/layout.tsx", "utf8")).toContain(
    "AuthorToasts",
  );
});

it("does nothing at all while the setting is off", async () => {
  const world = liveWorld();
  render(<AuthorToasts initialEnabled={false} store={world.store} />);
  await settle();
  expect(requests).toEqual([]);
  expect(world.store.getSnapshot().status).toBe("off");
});

it("reads the saved setting from the profile when none is given", async () => {
  vi.mocked(fetch).mockImplementation((input) =>
    Promise.resolve(
      String(input).endsWith("/api/me")
        ? Response.json({ liveActivityToasts: false })
        : Response.json({}),
    ),
  );
  const world = liveWorld();
  render(<AuthorToasts store={world.store} />);
  await settle();
  expect(world.store.getSnapshot().status).toBe("off");
});

it("toasts a new comment, naming the article", async () => {
  const world = liveWorld();
  render(<AuthorToasts initialEnabled store={world.store} />);
  await settle();
  inbox = [comment("n1")];
  await world.emit("inbox_changed", { notificationId: "n1" });
  await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
  expect(vi.mocked(toast).mock.calls[0][0]).toBe(
    "Mira commented on “Quiet Tools”",
  );
  expect(
    requests.every(
      (r) =>
        r.startsWith("GET") ||
        r.startsWith("POST /api/me/notifications/realtime"),
    ),
  ).toBe(true);
});

it("toasts a reply with reply wording", async () => {
  const world = liveWorld();
  render(<AuthorToasts initialEnabled store={world.store} />);
  await settle();
  inbox = [comment("r1", { kind: "comment_reply" })];
  await world.emit("inbox_changed", { notificationId: "r1" });
  await waitFor(() => expect(toast).toHaveBeenCalled());
  expect(vi.mocked(toast).mock.calls[0][0]).toBe(
    "Mira replied to your comment on “Quiet Tools”",
  );
});

it("toasts a comment like, but leaves article likes to their own signal", async () => {
  const world = liveWorld();
  render(<AuthorToasts initialEnabled store={world.store} />);
  await settle();
  inbox = [
    comment("l1", { kind: "comment_like" }),
    comment("l2", { kind: "post_like", excerpt: undefined }),
  ];
  await world.emit("inbox_changed", { notificationId: "l1" });
  await waitFor(() => expect(toast).toHaveBeenCalled());
  expect(vi.mocked(toast).mock.calls[0][0]).toBe(
    "Mira liked your comment on “Quiet Tools”",
  );
  await world.emit("inbox_changed", { notificationId: "l2" });
  await settle();
  expect(toast).toHaveBeenCalledTimes(1);
});

it("never marks anything read when toasting", async () => {
  const world = liveWorld();
  render(<AuthorToasts initialEnabled store={world.store} />);
  await settle();
  inbox = [comment("n1")];
  await world.emit("inbox_changed", { notificationId: "n1" });
  await waitFor(() => expect(toast).toHaveBeenCalled());
  expect(
    requests.filter((r) => r.startsWith("PUT") || r.includes("read-all")),
  ).toEqual([]);
});

it("toasts a like by article name", async () => {
  const world = liveWorld();
  render(<AuthorToasts initialEnabled store={world.store} />);
  await settle();
  await world.emit("activity_like", { postId: postA });
  await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
  expect(vi.mocked(toast).mock.calls[0][0]).toBe("Someone liked “Quiet Tools”");
});

it("merges a burst of events into one calm summary instead of stacking toasts", async () => {
  const world = liveWorld();
  render(<AuthorToasts initialEnabled store={world.store} />);
  await settle();
  const now = Date.now();
  const clock = vi.spyOn(Date, "now");
  clock.mockReturnValue(now);
  await world.emit("activity_like", { postId: postA, count: "1" });
  await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
  // Everything inside the five-second gap is held and merged.
  clock.mockReturnValue(now + 1_000);
  for (let i = 0; i < 4; i++)
    await world.emit("activity_like", { postId: postA, count: "1" });
  await world.emit("activity_like", { postId: postB, count: "2" });
  await settle();
  expect(toast).toHaveBeenCalledTimes(1);
  clock.mockRestore();
});

it("words a grouped like signal with its count", async () => {
  const world = liveWorld();
  render(<AuthorToasts initialEnabled store={world.store} />);
  await settle();
  await world.emit("activity_like", { postId: postA, count: "3" });
  await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
  expect(vi.mocked(toast).mock.calls[0][0]).toBe(
    "3 people liked “Quiet Tools”",
  );
});

it("holds a toast while the author is typing", async () => {
  const world = liveWorld();
  render(<AuthorToasts initialEnabled store={world.store} />);
  await settle();
  fireEvent.keyDown(document.body, { key: "a" });
  await world.emit("activity_like", { postId: postA, count: "1" });
  await settle();
  expect(toast).not.toHaveBeenCalled();
});

it("never toasts something that was already in the inbox, or the same one twice", async () => {
  inbox = [comment("old")];
  const world = liveWorld();
  render(<AuthorToasts initialEnabled store={world.store} />);
  await settle();
  await world.emit("inbox_changed", { notificationId: "old" });
  await settle();
  expect(toast).not.toHaveBeenCalled();
  inbox = [comment("new"), comment("old")];
  await world.emit("inbox_changed", { notificationId: "new" });
  await world.emit("inbox_changed", { notificationId: "new" });
  await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
});

it("ignores a stale notification and an unavailable one", async () => {
  const world = liveWorld();
  render(<AuthorToasts initialEnabled store={world.store} />);
  await settle();
  inbox = [
    comment("stale", {
      createdAt: new Date(Date.now() - 5 * 60_000).toISOString(),
    }),
    {
      id: "gone",
      createdAt: new Date().toISOString(),
      read: false,
      available: false,
    },
  ];
  await world.emit("inbox_changed", { notificationId: "stale" });
  await world.emit("inbox_changed", { notificationId: "gone" });
  await world.emit("inbox_changed", { notificationId: "not-in-the-list" });
  await settle();
  expect(toast).not.toHaveBeenCalled();
});

it("replays nothing after the connection drops and returns", async () => {
  inbox = [comment("n0")];
  const world = liveWorld();
  render(<AuthorToasts initialEnabled store={world.store} />);
  await settle();
  await world.status("subscribed");
  await world.status("down");
  inbox = [comment("n1"), comment("n0")];
  await world.status("subscribed");
  await settle();
  expect(toast).not.toHaveBeenCalled();
});

it("stops listening when the setting is turned off or the page closes", async () => {
  const world = liveWorld();
  const { unmount } = render(
    <AuthorToasts initialEnabled store={world.store} />,
  );
  await settle();
  act(
    () =>
      void window.dispatchEvent(
        new CustomEvent("zukx:live-toasts", { detail: false }),
      ),
  );
  await settle();
  expect(world.connection.close).toHaveBeenCalled();
  act(
    () =>
      void window.dispatchEvent(
        new CustomEvent("zukx:live-toasts", { detail: true }),
      ),
  );
  await settle();
  unmount();
  expect(world.store.getSnapshot().status).toBe("off");
});

it("Settings offers Live activity toasts, off by default, and saves the change", async () => {
  const saved: unknown[] = [];
  vi.mocked(fetch).mockImplementation((input, init) => {
    if (String(input).endsWith("/api/me/profile")) {
      saved.push(JSON.parse(String(init?.body)));
      return Promise.resolve(
        Response.json({ visibility: "public", liveActivityToasts: true }),
      );
    }
    return Promise.resolve(Response.json({}));
  });
  const heard = vi.fn();
  window.addEventListener("zukx:live-toasts", (event) =>
    heard((event as CustomEvent).detail),
  );
  const props = {
    theme: "light" as const,
    palette: "mono",
    onTheme: () => {},
    onPalette: () => {},
    onClose: () => {},
  };
  const { rerender } = render(
    <SettingsDialog
      profile={{ handle: "mira", firstName: "Mira", visibility: "public" }}
      {...props}
    />,
  );
  fireEvent.click(screen.getByRole("tab", { name: "Account" }));
  const toggle = screen.getByRole("switch", { name: "Live activity toasts" });
  expect(toggle).toHaveAttribute("aria-checked", "false");
  fireEvent.click(toggle);
  await waitFor(() => expect(toggle).toHaveAttribute("aria-checked", "true"));
  expect(saved).toEqual([{ liveActivityToasts: true }]);
  expect(heard).toHaveBeenCalledWith(true);

  rerender(
    <SettingsDialog
      profile={{
        handle: "mira",
        firstName: "Mira",
        visibility: "public",
        liveActivityToasts: true,
      }}
      {...props}
    />,
  );
  expect(
    screen.getByRole("switch", { name: "Live activity toasts" }),
  ).toHaveAttribute("aria-checked", "true");
});
