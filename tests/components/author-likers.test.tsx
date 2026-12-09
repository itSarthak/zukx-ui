// @vitest-environment jsdom
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ArticleEngagement } from "@/features/engagement/components/ArticleEngagement";
import { ReaderShell } from "@/features/reader/ReaderShell";

vi.mock("emoji-picker-element", () => ({}));
vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn() }),
}));

const postId = "4d7c386b-809c-440b-b3e4-b45b793d50ae";
const liker = (name: string, tone = 1) => ({
  displayName: name,
  avatarTone: tone,
  likedAt: new Date(Date.now() - 3 * 60_000).toISOString(),
});

let isAuthor = true;
let likersHandler: (url: URL) => unknown;
const calls: string[] = [];

beforeEach(() => {
  isAuthor = true;
  calls.length = 0;
  likersHandler = () => ({ items: [], nextCursor: null, total: 0 });
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    })),
  );
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), "http://localhost");
      calls.push(`${init?.method ?? "GET"} ${url.pathname}`);
      const path = url.pathname;
      const body =
        path === "/api/auth/viewer"
          ? { viewer: { displayName: "Mira", avatarTone: 1 } }
          : path.endsWith("/engagement")
            ? {
                likeCount: 2,
                commentCount: 0,
                viewer: { liked: false, bookmarked: false, isAuthor },
              }
            : path.endsWith("/likes")
              ? likersHandler(url)
              : path.endsWith("/comments")
                ? { items: [], nextCursor: null }
                : {};
      return Promise.resolve(Response.json(body));
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

function mount() {
  return render(
    <ReaderShell handle="mira">
      <ArticleEngagement postId={postId} />
    </ReaderShell>,
  );
}

it("gives a reader the like heart and never asks for the likers", async () => {
  isAuthor = false;
  mount();
  expect(
    await screen.findByRole("checkbox", { name: /like this article/i }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: /who liked/i }),
  ).not.toBeInTheDocument();
  expect(calls.some((c) => c.endsWith("/likes"))).toBe(false);
});

it("gives the author a button instead of a like toggle, and likes nothing", async () => {
  mount();
  const button = await screen.findByRole("button", {
    name: /see who liked this article, 2 likes/i,
  });
  expect(
    screen.queryByRole("checkbox", { name: /like this article/i }),
  ).toBeNull();
  likersHandler = () => ({
    items: [liker("Idris Bello")],
    nextCursor: null,
    total: 1,
  });
  fireEvent.click(button);
  await screen.findByText("Idris Bello");
  expect(calls.some((c) => c.startsWith("PUT") || c.startsWith("DELETE"))).toBe(
    false,
  );
});

it("lists who liked, newest first, with the total and when", async () => {
  likersHandler = () => ({
    items: [liker("Idris Bello", 2), liker("Ada Lovelace", 4)],
    nextCursor: null,
    total: 2,
  });
  mount();
  fireEvent.click(
    await screen.findByRole("button", { name: /see who liked this article/i }),
  );
  const dialog = await screen.findByRole("dialog", { name: /liked by/i });
  expect(within(dialog).getByRole("heading")).toHaveTextContent("Liked by · 2");
  const rows = within(dialog).getAllByRole("listitem");
  expect(
    rows.map((r) => r.querySelector("span:nth-of-type(2)")?.textContent),
  ).toEqual(["Idris Bello", "Ada Lovelace"]);
  expect(within(rows[0]).getByText("3m ago")).toBeInTheDocument();
});

it("says so when nobody has liked it yet, and closes", async () => {
  mount();
  fireEvent.click(
    await screen.findByRole("button", { name: /see who liked this article/i }),
  );
  expect(await screen.findByText(/no likes yet/i)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("loads the next people by itself when the bottom is reached", async () => {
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
  likersHandler = (url) =>
    url.searchParams.get("cursor") === "next"
      ? { items: [liker("Second Page")], nextCursor: null, total: 2 }
      : { items: [liker("First Page")], nextCursor: "next", total: 2 };
  mount();
  fireEvent.click(
    await screen.findByRole("button", { name: /see who liked this article/i }),
  );
  await screen.findByText("First Page");
  expect(
    screen.getByRole("status", { name: /loading more people/i }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /load more/i })).toBeNull();
  const current = observers.filter((o) => o.live).at(-1)!;
  act(() => {
    current.cb(
      [
        { isIntersecting: true, target: current.target },
      ] as unknown as IntersectionObserverEntry[],
      {} as IntersectionObserver,
    );
  });
  expect(await screen.findByText("Second Page")).toBeInTheDocument();
  expect(calls.filter((c) => c.endsWith("/likes")).length).toBe(2);
});

it("shows skeleton rows while the likers load, and a placeholder heart until engagement arrives", async () => {
  let release: (value: Response) => void = () => {};
  const base = vi.mocked(fetch).getMockImplementation()!;
  vi.mocked(fetch).mockImplementation((input, init) => {
    const url = new URL(String(input), "http://localhost");
    if (url.pathname.endsWith("/likes")) {
      return new Promise<Response>((resolve) => {
        release = resolve;
      });
    }
    return base(input, init);
  });
  const { container } = mount();
  // Before engagement arrives there is neither a reader's heart nor the author's button.
  expect(container.querySelector("section[aria-busy='true']")).not.toBeNull();
  fireEvent.click(
    await screen.findByRole("button", { name: /see who liked this article/i }),
  );
  const loading = await screen.findByRole("status", {
    name: /loading who liked this/i,
  });
  expect(loading.querySelectorAll("li")).toHaveLength(5);
  await act(async () => {
    release(
      Response.json({
        items: [liker("Idris Bello")],
        nextCursor: null,
        total: 1,
      }),
    );
  });
  expect(await screen.findByText("Idris Bello")).toBeInTheDocument();
  expect(
    screen.queryByRole("status", { name: /loading who liked this/i }),
  ).toBeNull();
});
