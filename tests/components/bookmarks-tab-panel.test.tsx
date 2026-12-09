// @vitest-environment jsdom
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { BookmarkItem } from "@/features/engagement/api/client";
import { BookmarksTabPanel } from "@/features/engagement/components/BookmarksTabPanel";

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn() }),
}));

const open = (
  id: string,
  over: Partial<Extract<BookmarkItem, { available: true }>> = {},
): BookmarkItem => ({
  postId: id,
  available: true,
  title: "Title " + id,
  authorName: "Mira Writer",
  url: "/@mira/" + id,
  summary: "Summary of " + id,
  savedAt: "2026-12-01T10:00:00Z",
  ...over,
});
const gone = (id: string): BookmarkItem => ({
  postId: id,
  available: false,
  savedAt: "2026-12-01T10:00:00Z",
});

let items: BookmarkItem[] = [];
let counts = { all: 0, available: 0, unavailable: 0 };

beforeEach(() => {
  items = [open("a1"), open("a2"), gone("u1")];
  counts = { all: 3, available: 2, unavailable: 1 };
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL, init: RequestInit = {}) => {
      const url = new URL(String(input), "http://localhost");
      if (init.method === "DELETE")
        return Promise.resolve(Response.json({ bookmarked: false }));
      const filter = url.searchParams.get("filter") ?? "all";
      const shown = items.filter(
        (i) => filter === "all" || (filter === "available") === i.available,
      );
      const cursor = url.searchParams.get("cursor");
      return Promise.resolve(
        Response.json({
          items: cursor ? [open("late", { title: "Late page" })] : shown,
          nextCursor:
            !cursor && filter === "all" && items.length > 3 ? "next" : null,
          ...(cursor ? {} : { counts }),
        }),
      );
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

const filters = () =>
  vi
    .mocked(fetch)
    .mock.calls.map(([url]) =>
      new URL(String(url), "http://localhost").searchParams.get("filter"),
    );

it("shows All Saved, Available and Unavailable tabs with counts", async () => {
  render(<BookmarksTabPanel />);
  await screen.findByText("Title a1");
  expect(
    screen.getByRole("tablist", { name: /bookmarks/i }),
  ).toBeInTheDocument();
  expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual([
    "All Saved 3",
    "Available 2",
    "Unavailable 1",
  ]);
  expect(screen.getByRole("tab", { name: /all saved/i })).toHaveAttribute(
    "aria-selected",
    "true",
  );
});

it("moves between tabs with the arrow keys, Home and End", async () => {
  render(<BookmarksTabPanel />);
  await screen.findByText("Title a1");
  const all = screen.getByRole("tab", { name: /all saved/i });
  expect(all).toHaveAttribute("tabindex", "0");
  expect(screen.getByRole("tab", { name: /^available/i })).toHaveAttribute(
    "tabindex",
    "-1",
  );

  fireEvent.keyDown(all, { key: "ArrowRight" });
  expect(screen.getByRole("tab", { name: /^available/i })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await waitFor(() =>
    expect(screen.queryByText(/unavailable article/i)).toBeNull(),
  );
  expect(filters().at(-1)).toBe("available");

  fireEvent.keyDown(screen.getByRole("tab", { name: /^available/i }), {
    key: "ArrowRight",
  });
  expect(screen.getByRole("tab", { name: /^unavailable/i })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  fireEvent.keyDown(screen.getByRole("tab", { name: /^unavailable/i }), {
    key: "ArrowRight",
  });
  expect(screen.getByRole("tab", { name: /all saved/i })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  fireEvent.keyDown(screen.getByRole("tab", { name: /all saved/i }), {
    key: "ArrowLeft",
  });
  expect(screen.getByRole("tab", { name: /^unavailable/i })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  fireEvent.keyDown(screen.getByRole("tab", { name: /^unavailable/i }), {
    key: "Home",
  });
  expect(screen.getByRole("tab", { name: /all saved/i })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  fireEvent.keyDown(screen.getByRole("tab", { name: /all saved/i }), {
    key: "End",
  });
  expect(screen.getByRole("tab", { name: /^unavailable/i })).toHaveAttribute(
    "aria-selected",
    "true",
  );
});

it("renders available articles as links with title, author and summary", async () => {
  render(<BookmarksTabPanel />);
  const link = await screen.findByRole("link", { name: /Title a1/ });
  expect(link).toHaveAttribute("href", "/@mira/a1");
  const card = link.closest("li")!;
  expect(card).toHaveTextContent("Mira Writer");
  expect(card).toHaveTextContent("Summary of a1");
});

it("renders an unavailable article as a redacted card with Remove", async () => {
  render(<BookmarksTabPanel />);
  const card = (await screen.findByText(/unavailable article/i)).closest("li")!;
  expect(within(card).queryByRole("link")).toBeNull();
  expect(card).not.toHaveTextContent("Mira");
  fireEvent.click(within(card).getByRole("button", { name: /remove/i }));
  await waitFor(() =>
    expect(screen.queryByText(/unavailable article/i)).toBeNull(),
  );
  const call = vi
    .mocked(fetch)
    .mock.calls.find(([, init]) => (init as RequestInit)?.method === "DELETE")!;
  expect(String(call[0])).toBe("/api/me/bookmarks/u1");
  expect(screen.getByRole("tab", { name: /^unavailable/i })).toHaveTextContent(
    "Unavailable 0",
  );
  expect(screen.getByRole("tab", { name: /all saved/i })).toHaveTextContent(
    "All Saved 2",
  );
});

it("can remove an available bookmark too", async () => {
  render(<BookmarksTabPanel />);
  const card = (await screen.findByText("Title a1")).closest("li")!;
  fireEvent.click(within(card).getByRole("button", { name: /remove/i }));
  await waitFor(() => expect(screen.queryByText("Title a1")).toBeNull());
  expect(screen.getByRole("tab", { name: /^available/i })).toHaveTextContent(
    "Available 1",
  );
});

it("shows an empty state per tab", async () => {
  items = [];
  counts = { all: 0, available: 0, unavailable: 0 };
  render(<BookmarksTabPanel />);
  expect(await screen.findByText(/nothing saved yet/i)).toBeInTheDocument();
  fireEvent.keyDown(screen.getByRole("tab", { name: /all saved/i }), {
    key: "ArrowRight",
  });
  expect(await screen.findByText(/no available articles/i)).toBeInTheDocument();
  fireEvent.keyDown(screen.getByRole("tab", { name: /^available/i }), {
    key: "ArrowRight",
  });
  expect(
    await screen.findByText(/nothing is unavailable/i),
  ).toBeInTheDocument();
});

it("pages with a keyset cursor", async () => {
  items = [open("a1"), open("a2"), open("a3"), open("a4")];
  counts = { all: 4, available: 4, unavailable: 0 };
  render(<BookmarksTabPanel />);
  await screen.findByText("Title a1");
  fireEvent.click(screen.getByRole("button", { name: /load more/i }));
  expect(await screen.findByText("Late page")).toBeInTheDocument();
});

it("shows a retryable error", async () => {
  vi.mocked(fetch).mockResolvedValue(
    Response.json({ code: "x" }, { status: 502 }),
  );
  render(<BookmarksTabPanel />);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    /couldn.t load your bookmarks/i,
  );
  expect(
    screen.getByRole("button", { name: /try again/i }),
  ).toBeInTheDocument();
});
