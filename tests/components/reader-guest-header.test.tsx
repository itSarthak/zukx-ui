// @vitest-environment jsdom
import { render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Article } from "@/features/reader/Article";
import type { PublicArticle } from "@/features/reader/reader-types";

const article: PublicArticle = {
  state: "public",
  postId: "4d7c386b-809c-440b-b3e4-b45b793d50ae",
  handle: "mira",
  authorName: "Mira Writer",
  title: "Field notes",
  description: "A short deck",
  slug: "field-notes",
  firstPublishedAt: "2026-11-30T00:00:00Z",
  coverAssetId: null,
  canonicalUrl: "http://localhost:3000/@mira/field-notes",
  readerThemeCode: 1,
  wide: false,
  tags: [],
  blocks: [{ id: "one", type: "text", text: "Body" }],
};

function stubRoutes(viewer: unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/auth/viewer"))
        return Promise.resolve(Response.json({ viewer }));
      if (url.includes("/engagement"))
        return Promise.resolve(
          Response.json({ likeCount: 3, commentCount: 0, viewer: null }),
        );
      return Promise.resolve(Response.json({ items: [], nextCursor: null }));
    }),
  );
}

beforeEach(() => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
  window.history.replaceState({}, "", "/@mira/field-notes");
});
afterEach(() => vi.unstubAllGlobals());

it("shows a guest only the theme toggle in the header, with no Sign in, Bookmark or Bell", async () => {
  stubRoutes(null);
  render(<Article article={article} />);
  const header = screen.getAllByRole("banner")[0];
  expect(
    await within(header).findByRole("button", { name: /theme/i }),
  ).toBeInTheDocument();
  expect(within(header).queryByRole("link", { name: /sign in/i })).toBeNull();
  expect(within(header).getAllByRole("button")).toHaveLength(1);
  expect(header).not.toHaveTextContent(/bookmark/i);
  expect(screen.queryByRole("button", { name: /bookmarks|saved/i })).toBeNull();
  expect(screen.queryByRole("button", { name: /notifications/i })).toBeNull();
  expect(
    await screen.findByRole("group", { name: /article engagement/i }),
  ).toBeInTheDocument();
  expect(header).not.toHaveTextContent(/save/i);
  // The bar offers "Save for later"; pressing it asks a guest to sign in instead of saving.
  const save = screen.getByRole("button", { name: "Save for later" });
  expect(save).toHaveAttribute("aria-pressed", "false");
  expect(screen.queryByRole("button", { name: /^saved/i })).toBeNull();
});

it("does not show the Sign in link to a signed-in reader", async () => {
  stubRoutes({ displayName: "Ada", avatarTone: 1 });
  render(<Article article={article} />);
  await waitFor(() =>
    expect(screen.queryByRole("link", { name: /sign in/i })).toBeNull(),
  );
});

it("shows a signed-in reader the notifications bell with the live unread count", async () => {
  stubRoutes({ displayName: "Ada", avatarTone: 1 });
  const original = vi.mocked(fetch).getMockImplementation()!;
  vi.mocked(fetch).mockImplementation((input, init) =>
    String(input).includes("/unread-count")
      ? Promise.resolve(Response.json({ unread: 4 }))
      : original(input, init),
  );
  render(<Article article={article} />);
  expect(
    await screen.findByRole("button", { name: "Notifications, 4 unread" }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: /sign in/i })).toBeNull();
});

it("renders no engagement for the owner preview", () => {
  stubRoutes(null);
  render(<Article article={article} owner />);
  expect(
    screen.queryByRole("group", { name: /article engagement/i }),
  ).toBeNull();
});
