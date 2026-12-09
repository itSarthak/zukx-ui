// @vitest-environment jsdom
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type {
  NotificationItem,
  NotificationPage,
} from "@/features/engagement/api/client";
import {
  NotificationsPanel,
  type InboxStore,
} from "@/features/engagement/components/NotificationsPanel";

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

const available = (
  id: string,
  overrides: Partial<Extract<NotificationItem, { available: true }>> = {},
): NotificationItem => ({
  id,
  kind: "post_comment",
  actor: { displayName: "Mira Writer", avatarTone: 3 },
  postTitle: "Quiet Tools",
  excerpt: "Loved the part about ink.",
  createdAt: new Date(Date.now() - 5 * 60_000).toISOString(),
  read: false,
  available: true,
  ...overrides,
});

const page = (
  items: NotificationItem[],
  extra: Partial<NotificationPage> = {},
): NotificationPage => ({
  items,
  nextCursor: null,
  counts: { unread: items.filter((i) => !i.read).length, all: items.length },
  markAllThrough: "boundary-1.sig",
  ...extra,
});

function fakeStore(): InboxStore & {
  bump: () => void;
  setUnread: ReturnType<typeof vi.fn>;
} {
  let snapshot = { unread: 2, listVersion: 0 };
  const listeners = new Set<() => void>();
  return {
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => snapshot,
    setUnread: vi.fn((unread: number) => {
      snapshot = { ...snapshot, unread };
      listeners.forEach((l) => l());
    }),
    bump: () => {
      snapshot = { ...snapshot, listVersion: snapshot.listVersion + 1 };
      listeners.forEach((l) => l());
    },
  };
}

type Handler = (url: URL, init: RequestInit) => unknown;
let handler: Handler;
const requests = () =>
  vi.mocked(fetch).mock.calls.map(([url, init]) => {
    const parsed = new URL(String(url), "http://localhost");
    return {
      method: (init as RequestInit | undefined)?.method ?? "GET",
      path: parsed.pathname,
      query: parsed.searchParams,
      body: (init as RequestInit | undefined)?.body
        ? JSON.parse(String((init as RequestInit).body))
        : undefined,
    };
  });

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL, init: RequestInit = {}) => {
      const result = handler(new URL(String(input), "http://localhost"), init);
      return Promise.resolve(
        result instanceof Response ? result : Response.json(result ?? {}),
      );
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

function mount(options: { onNavigate?: (url: string) => void } = {}) {
  const store = fakeStore();
  const onNavigate = options.onNavigate ?? vi.fn();
  render(<NotificationsPanel store={store} onNavigate={onNavigate} />);
  return { store, onNavigate };
}

it("opens on Unread with Unread and All counts", async () => {
  handler = (url) =>
    url.searchParams.get("unread") === "true"
      ? page([available("n1"), available("n2")], {
          counts: { unread: 2, all: 7 },
        })
      : page([]);
  mount();
  expect((await screen.findAllByText(/commented on/)).length).toBe(2);
  const tabs = screen.getAllByRole("tab");
  expect(tabs.map((t) => t.textContent)).toEqual(["Unread 2", "All 7"]);
  expect(screen.getByRole("tab", { name: /unread/i })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  expect(requests()[0].query.get("unread")).toBe("true");
});

it("shows the actor's profile image when they have one", async () => {
  const assetId = "0b1d7a52-2a4c-4f48-9a8d-6f6f6f6f6f6f";
  handler = () =>
    page([
      available("a", {
        actor: {
          displayName: "Mira Writer",
          avatarTone: 3,
          avatarAssetId: assetId,
        },
      }),
      available("b"),
    ]);
  mount();
  const rows = await screen.findAllByRole("listitem");
  expect(rows[0].querySelector("img")).toHaveAttribute(
    "src",
    expect.stringMatching(new RegExp(`/media/${assetId}$`)),
  );
  expect(rows[1].querySelector("img")).toBeNull();
});

it("words like notifications and omits the excerpt for an article like", async () => {
  handler = () =>
    page([
      available("a", { kind: "post_like", excerpt: undefined }),
      available("b", {
        kind: "comment_like",
        excerpt: "Loved the part about ink.",
      }),
    ]);
  mount();
  const article = (await screen.findByText(/^liked$/)).closest("li")!;
  expect(article).toHaveTextContent("Mira Writer liked “Quiet Tools”");
  expect(within(article).queryByText("Loved the part about ink.")).toBeNull();
  const reply = screen.getByText(/liked your comment on/).closest("li")!;
  expect(reply).toHaveTextContent(
    "Mira Writer liked your comment on “Quiet Tools”",
  );
  expect(
    within(reply).getByText("Loved the part about ink."),
  ).toBeInTheDocument();
});

it("bolds only the person and the article title, and badges the avatar with the action", async () => {
  handler = () =>
    page([
      available("a"),
      available("b", { kind: "comment_reply" }),
      available("c", { kind: "post_like", excerpt: undefined }),
      available("d", { kind: "comment_like" }),
    ]);
  mount();
  const rows = await screen.findAllByRole("listitem");
  expect(
    Array.from(rows[0].querySelectorAll("strong")).map((el) => el.textContent),
  ).toEqual(["Mira Writer", "“Quiet Tools”"]);
  expect(
    rows.map((row) =>
      row.querySelector("[data-action]")?.getAttribute("data-action"),
    ),
  ).toEqual(["post_comment", "comment_reply", "post_like", "comment_like"]);
});

it("shows the actor, a kind-specific summary, the excerpt, and an unread marker", async () => {
  handler = () =>
    page([
      available("a"),
      available("b", {
        kind: "comment_reply",
        read: true,
        excerpt: "A reply!",
      }),
    ]);
  mount();
  const comment = (await screen.findByText(/commented on/)).closest("li")!;
  expect(comment).toHaveTextContent("Mira Writer commented on “Quiet Tools”");
  expect(
    within(comment).getByText("Loved the part about ink."),
  ).toBeInTheDocument();
  expect(within(comment).getByText("5m ago")).toBeInTheDocument();
  expect(within(comment).getByLabelText("Unread")).toBeInTheDocument();
  expect(comment.querySelector("[data-avatar-tone='3']")).toHaveTextContent(
    "MW",
  );
  const reply = screen.getByText(/replied to your comment/).closest("li")!;
  expect(reply).toHaveTextContent(
    "Mira Writer replied to your comment on “Quiet Tools”",
  );
  expect(within(reply).queryByLabelText("Unread")).toBeNull();
});

it("moves between tabs with the arrow keys and reloads the matching list", async () => {
  handler = (url) =>
    url.searchParams.get("unread") === "true"
      ? page([available("u1", { excerpt: "unread one" })])
      : page([
          available("u1", { excerpt: "unread one" }),
          available("r1", { read: true, excerpt: "already read" }),
        ]);
  mount();
  await screen.findByText("unread one");
  const unreadTab = screen.getByRole("tab", { name: /unread/i });
  expect(unreadTab).toHaveAttribute("tabindex", "0");
  expect(screen.getByRole("tab", { name: /^all/i })).toHaveAttribute(
    "tabindex",
    "-1",
  );
  fireEvent.keyDown(unreadTab, { key: "ArrowRight" });
  expect(await screen.findByText("already read")).toBeInTheDocument();
  expect(screen.getByRole("tab", { name: /^all/i })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  fireEvent.keyDown(screen.getByRole("tab", { name: /^all/i }), {
    key: "ArrowLeft",
  });
  await waitFor(() => expect(screen.queryByText("already read")).toBeNull());
  fireEvent.keyDown(screen.getByRole("tab", { name: /unread/i }), {
    key: "End",
  });
  expect(screen.getByRole("tab", { name: /^all/i })).toHaveAttribute(
    "aria-selected",
    "true",
  );
});

it("selecting a notification marks it read, updates the badge, then navigates", async () => {
  handler = (url, init) =>
    init.method === "PUT"
      ? { read: true, targetUrl: "/@mira/quiet-tools#comment-c1" }
      : page([available("n1"), available("n2")]);
  const { store, onNavigate } = mount();
  fireEvent.click(
    await screen
      .findAllByRole("button", { name: /commented on/i })
      .then((b) => b[0]),
  );
  await waitFor(() =>
    expect(onNavigate).toHaveBeenCalledWith("/@mira/quiet-tools#comment-c1"),
  );
  const put = requests().find((r) => r.method === "PUT")!;
  expect(put.path).toBe("/api/me/notifications/n1/read");
  expect(store.setUnread).toHaveBeenCalledWith(1);
});

it("does not navigate when the read call fails, and says so", async () => {
  handler = (url, init) =>
    init.method === "PUT"
      ? new Response("{}", { status: 502 })
      : page([available("n1")]);
  const { onNavigate } = mount();
  fireEvent.click(await screen.findByRole("button", { name: /commented on/i }));
  expect(await screen.findByRole("alert")).toHaveTextContent(/couldn.t open/i);
  expect(onNavigate).not.toHaveBeenCalled();
});

it("renders an unavailable notification as a redacted card that can still be dismissed", async () => {
  handler = (url, init) =>
    init.method === "PUT"
      ? { read: true, targetUrl: null }
      : page([
          {
            id: "gone",
            createdAt: new Date().toISOString(),
            read: false,
            available: false,
          },
        ]);
  const { onNavigate } = mount();
  const card = await screen.findByText(/no longer available/i);
  expect(card.closest("li")).not.toHaveTextContent("Mira");
  fireEvent.click(screen.getByRole("button", { name: /no longer available/i }));
  await waitFor(() =>
    expect(requests().some((r) => r.method === "PUT")).toBe(true),
  );
  expect(onNavigate).not.toHaveBeenCalled();
});

it("sends the issued boundary with Mark all as read and then reloads", async () => {
  let reads = 0;
  handler = (url, init) => {
    if (init.method === "POST") return { marked: 2, unread: 0 };
    reads++;
    return reads === 1
      ? page([available("n1"), available("n2")], {
          markAllThrough: "boundary-1.sig",
        })
      : page(
          [available("n1", { read: true }), available("n2", { read: true })],
          { markAllThrough: "boundary-2.sig", counts: { unread: 0, all: 2 } },
        );
  };
  const { store } = mount();
  fireEvent.click(
    await screen.findByRole("button", { name: /mark all as read/i }),
  );
  await waitFor(() => expect(store.setUnread).toHaveBeenCalledWith(0));
  const post = requests().find((r) => r.method === "POST")!;
  expect(post.path).toBe("/api/me/notifications/read-all");
  expect(post.body).toEqual({ through: "boundary-1.sig" });
  await waitFor(() => expect(reads).toBe(2));
});

it("keeps the issued boundary when a live signal reloads the list, so newer items stay unread", async () => {
  let reads = 0;
  handler = (url, init) => {
    if (init.method === "POST") return { marked: 1, unread: 1 };
    reads++;
    return reads === 1
      ? page([available("n1")], { markAllThrough: "boundary-1.sig" })
      : page([available("n2"), available("n1")], {
          markAllThrough: "boundary-LATER.sig",
        });
  };
  const { store } = mount();
  await screen.findByText(/commented on/);
  act(() => store.bump());
  await waitFor(() =>
    expect(
      screen.getAllByRole("button", { name: /commented on/i }),
    ).toHaveLength(2),
  );
  fireEvent.click(screen.getByRole("button", { name: /mark all as read/i }));
  await waitFor(() =>
    expect(requests().some((r) => r.method === "POST")).toBe(true),
  );
  expect(requests().find((r) => r.method === "POST")!.body).toEqual({
    through: "boundary-1.sig",
  });
});

it("reloads and explains when the boundary is rejected", async () => {
  let reads = 0;
  handler = (url, init) => {
    if (init.method === "POST") return new Response("{}", { status: 422 });
    reads++;
    return page([available("n1")], { markAllThrough: "boundary-" + reads });
  };
  mount();
  fireEvent.click(
    await screen.findByRole("button", { name: /mark all as read/i }),
  );
  expect(await screen.findByRole("alert")).toHaveTextContent(/inbox changed/i);
  await waitFor(() => expect(reads).toBe(2));
});

it("hides Mark all as read when nothing is unread and shows a caught-up message", async () => {
  handler = () => page([], { counts: { unread: 0, all: 4 } });
  mount();
  expect(await screen.findByText(/all caught up/i)).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: /mark all as read/i }),
  ).toBeNull();
});

function mockObserver() {
  const observers: Array<{
    cb: IntersectionObserverCallback;
    target: Element | null;
    live: boolean;
  }> = [];
  class MockIntersectionObserver {
    record: (typeof observers)[number];
    constructor(cb: IntersectionObserverCallback) {
      this.record = { cb, target: null, live: true };
      observers.push(this.record);
    }
    observe = (el: Element) => {
      this.record.target = el;
    };
    disconnect = () => {
      this.record.live = false;
    };
    unobserve = vi.fn();
    takeRecords = () => [];
  }
  vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);
  return {
    /** Scrolls the bottom of the list into view for the current observer. */
    reachBottom() {
      const current = observers.filter((o) => o.live).at(-1);
      if (!current?.target) throw new Error("nothing is observing the bottom");
      act(() => {
        current.cb(
          [
            { isIntersecting: true, target: current.target },
          ] as unknown as IntersectionObserverEntry[],
          {} as IntersectionObserver,
        );
      });
    },
  };
}

it("loads the next page by itself at the bottom, with a spinner and no button", async () => {
  const bottom = mockObserver();
  handler = (url) =>
    url.searchParams.get("cursor") === "next"
      ? page([available("n3", { excerpt: "third" })])
      : page([available("n1", { excerpt: "first" })], { nextCursor: "next" });
  mount();
  await screen.findByText("first");
  expect(screen.queryByRole("button", { name: /load more/i })).toBeNull();
  expect(
    screen.getByRole("status", { name: /loading more notifications/i }),
  ).toBeInTheDocument();
  bottom.reachBottom();
  expect(await screen.findByText("third")).toBeInTheDocument();
  expect(screen.queryByRole("status", { name: /loading more/i })).toBeNull();
});

it("stops auto-loading after a failure and offers Try again", async () => {
  const bottom = mockObserver();
  let failing = true;
  handler = (url) =>
    url.searchParams.get("cursor") === "next"
      ? failing
        ? new Response("{}", { status: 502 })
        : page([available("n3", { excerpt: "third" })])
      : page([available("n1", { excerpt: "first" })], { nextCursor: "next" });
  mount();
  await screen.findByText("first");
  bottom.reachBottom();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    /couldn.t load more/i,
  );
  const calls = requests().length;
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(requests().length).toBe(calls);
  failing = false;
  fireEvent.click(screen.getByRole("button", { name: /try again/i }));
  expect(await screen.findByText("third")).toBeInTheDocument();
});

it("pages with a keyset cursor", async () => {
  handler = (url) =>
    url.searchParams.get("cursor") === "next"
      ? page([available("n3", { excerpt: "third" })])
      : page([available("n1", { excerpt: "first" })], { nextCursor: "next" });
  mount();
  await screen.findByText("first");
  fireEvent.click(screen.getByRole("button", { name: /load more/i }));
  expect(await screen.findByText("third")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /load more/i })).toBeNull();
});

it("shows a retryable error", async () => {
  handler = () => new Response("{}", { status: 502 });
  mount();
  expect(await screen.findByRole("alert")).toHaveTextContent(/couldn.t load/i);
  expect(
    screen.getByRole("button", { name: /try again/i }),
  ).toBeInTheDocument();
});

it("never marks anything read just by loading or reloading", async () => {
  handler = () => page([available("n1")]);
  const { store } = mount();
  await screen.findByText(/commented on/);
  act(() => store.bump());
  await waitFor(() =>
    expect(requests().filter((r) => r.method === "GET").length).toBeGreaterThan(
      1,
    ),
  );
  expect(requests().every((r) => r.method === "GET")).toBe(true);
});

it("shows skeleton rows and unknown counts while the first page loads, then the real list", async () => {
  let release: (value: Response) => void = () => {};
  vi.stubGlobal(
    "fetch",
    vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          release = resolve;
        }),
    ),
  );
  mount();
  const loading = await screen.findByRole("status", {
    name: /loading notifications/i,
  });
  expect(loading.querySelectorAll("li")).toHaveLength(4);
  expect(screen.queryByText("Loading…")).toBeNull();
  expect(
    screen.getAllByRole("tab").map((tab) => tab.textContent?.trim()),
  ).toEqual(["Unread", "All"]);
  await act(async () => {
    release(Response.json(page([available("n1")])));
  });
  expect(await screen.findByText("Loved the part about ink.")).toBeVisible();
  expect(
    screen.queryByRole("status", { name: /loading notifications/i }),
  ).toBeNull();
  expect(screen.getAllByRole("tab")[0]).toHaveTextContent("Unread 1");
});

it("shows the row as busy while a notification is being opened", async () => {
  let finish: (value: Response) => void = () => {};
  handler = (url, init) => {
    if (init.method === "PUT" && url.pathname.endsWith("/read")) {
      return new Promise<Response>((resolve) => {
        finish = resolve;
      });
    }
    return page([available("n1"), available("n2")]);
  };
  vi.mocked(fetch).mockImplementation((input, init = {}) => {
    const result = handler(new URL(String(input), "http://localhost"), init);
    return Promise.resolve(result as Response).then((value) =>
      value instanceof Response ? value : Response.json(value ?? {}),
    );
  });
  mount();
  const row = (await screen.findAllByRole("listitem"))[0];
  fireEvent.click(within(row).getByRole("button"));
  await waitFor(() =>
    expect(within(row).getByRole("button")).toHaveAttribute(
      "aria-busy",
      "true",
    ),
  );
  expect(
    screen.getAllByRole("listitem").every((li) => {
      const button = within(li).getByRole("button");
      return (button as HTMLButtonElement).disabled;
    }),
  ).toBe(true);
  await act(async () => {
    finish(Response.json({ read: true, targetUrl: null }));
  });
  await waitFor(() =>
    expect(within(row).getByRole("button")).not.toHaveAttribute("aria-busy"),
  );
});
