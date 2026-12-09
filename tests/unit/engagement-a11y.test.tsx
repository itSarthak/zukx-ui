// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ArticleEngagement } from "@/features/engagement/components/ArticleEngagement";
import { ReaderShell } from "@/features/reader/ReaderShell";

vi.mock("emoji-picker-element", () => ({}));
vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn() }),
}));

const postId = "4d7c386b-809c-440b-b3e4-b45b793d50ae";
const reply = {
  id: "c2",
  parentId: "c1",
  createdAt: "2026-12-01T10:05:00Z",
  author: { displayName: "Sam", avatarTone: 3, isArticleAuthor: false },
  body: "A reply",
  removed: false,
  likeCount: 0,
  replyCount: 0,
  viewer: { liked: false, isOwner: false },
};
const root = {
  ...reply,
  id: "c1",
  parentId: null,
  body: "A root",
  replyCount: 1,
};

function serve(viewer: object | null) {
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), "http://localhost");
      const path = url.pathname;
      const body = path.startsWith("/api/me/bookmarks/")
        ? { bookmarked: init?.method === "PUT" }
        : path === "/api/auth/viewer"
          ? { viewer }
          : path.endsWith("/engagement")
            ? {
                likeCount: 2,
                commentCount: 1,
                viewer: viewer ? { liked: false, bookmarked: false } : null,
              }
            : path.endsWith("/comments")
              ? {
                  items: url.searchParams.get("parentId") ? [reply] : [root],
                  nextCursor: null,
                }
              : path === "/api/me/notifications/unread-count"
                ? { unread: 1 }
                : path === "/api/me/bookmarks"
                  ? {
                      items: [],
                      nextCursor: null,
                      counts: { all: 0, available: 0, unavailable: 0 },
                    }
                  : path === "/api/me/notifications"
                    ? {
                        items: [],
                        nextCursor: null,
                        counts: { unread: 0, all: 0 },
                        markAllThrough: "x.y",
                      }
                    : {};
      return Promise.resolve(Response.json(body));
    }),
  );
}

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: query.includes("hover: hover"),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    })),
  );
});
afterEach(() => vi.unstubAllGlobals());

const NAMED =
  'button, a[href], input:not([type="hidden"]), textarea, select, [role="tab"], [role="switch"]';

/** The accessible name a screen reader would announce, close enough for a sweep. */
function nameOf(element: Element): string {
  const label = element.getAttribute("aria-label");
  if (label) return label.trim();
  const by = element.getAttribute("aria-labelledby");
  if (by) {
    return by
      .split(/\s+/)
      .map((id) => document.getElementById(id)?.textContent ?? "")
      .join(" ")
      .trim();
  }
  if (element.id) {
    const forLabel = document.querySelector(`label[for="${element.id}"]`);
    if (forLabel?.textContent) return forLabel.textContent.trim();
  }
  const wrapped = element.closest("label");
  if (wrapped?.textContent) return wrapped.textContent.trim();
  return (
    (element.textContent ?? "").trim() ||
    (element.getAttribute("placeholder") ?? "").trim()
  );
}

function sweep(container: HTMLElement) {
  const problems: string[] = [];
  for (const element of container.querySelectorAll(NAMED)) {
    if (element.closest("[hidden]")) continue;
    if (!nameOf(element))
      problems.push(`no accessible name: ${element.outerHTML.slice(0, 120)}`);
    const tabindex = element.getAttribute("tabindex");
    if (tabindex && Number(tabindex) > 0)
      problems.push(`positive tabindex: ${element.outerHTML.slice(0, 120)}`);
    if (element.tagName === "BUTTON" && !element.getAttribute("type")) {
      problems.push(`button without type: ${element.outerHTML.slice(0, 120)}`);
    }
  }
  for (const element of container.querySelectorAll(
    '[role="button"], [onclick]',
  )) {
    if (element.tagName !== "BUTTON" && element.tagName !== "A") {
      problems.push(`non-native control: ${element.outerHTML.slice(0, 120)}`);
    }
  }
  for (const icon of container.querySelectorAll("svg")) {
    if (
      !icon.closest("[aria-hidden='true']") &&
      icon.getAttribute("aria-hidden") !== "true" &&
      !icon.getAttribute("aria-label")
    ) {
      problems.push(
        `icon exposed to assistive tech: ${icon.outerHTML.slice(0, 80)}`,
      );
    }
  }
  return problems;
}

it("names every control for a signed-in reader, comments and replies included", async () => {
  serve({ displayName: "Ada", avatarTone: 1 });
  const { container } = render(
    <ReaderShell handle="mira">
      <ArticleEngagement postId={postId} />
    </ReaderShell>,
  );
  await screen.findByText("A root");
  fireEvent.click(screen.getByRole("button", { name: /1 repl/i }));
  await screen.findByText("A reply");
  fireEvent.click(screen.getAllByRole("button", { name: /^reply/i })[0]);
  expect(sweep(container)).toEqual([]);
});

it("names every control for a guest", async () => {
  serve(null);
  const { container } = render(
    <ReaderShell handle="mira">
      <ArticleEngagement postId={postId} />
    </ReaderShell>,
  );
  await screen.findByText("A root");
  await screen.findByRole("button", { name: /theme/i });
  expect(sweep(container)).toEqual([]);
});

it("names the controls in the bookmarks and inbox views", async () => {
  serve({ displayName: "Ada", avatarTone: 1 });
  const { container } = render(
    <ReaderShell handle="mira">
      <p>article</p>
    </ReaderShell>,
  );
  fireEvent.click(await screen.findByRole("button", { name: "Settings" }));
  fireEvent.click(screen.getByRole("tab", { name: "Bookmarks" }));
  await screen.findByText(/nothing saved yet/i);
  expect(sweep(container)).toEqual([]);
  fireEvent.click(screen.getAllByRole("button", { name: /^close/i })[0]);
  fireEvent.click(
    await screen.findByRole("button", { name: /^notifications/i }),
  );
  fireEvent.click(
    await screen.findByRole("button", { name: /open full inbox/i }),
  );
  await screen.findByRole("dialog", { name: "Inbox" });
  expect(sweep(container)).toEqual([]);
});

it("keeps the toolbar controls reachable by keyboard in a logical order", async () => {
  serve({ displayName: "Ada", avatarTone: 1 });
  render(
    <ReaderShell handle="mira">
      <ArticleEngagement postId={postId} />
    </ReaderShell>,
  );
  await screen.findByText("A root");
  const stops = [
    ...document.querySelectorAll<HTMLElement>(
      "button, a[href], textarea, input:not([type='hidden'])",
    ),
  ]
    .filter((element) => !element.closest("[hidden]") && element.tabIndex >= 0)
    .map((element) => nameOf(element));
  const first = (pattern: RegExp) =>
    stops.findIndex((name) => pattern.test(name));
  expect(first(/theme/i)).toBeGreaterThanOrEqual(0);
  expect(first(/^notifications/i)).toBeGreaterThan(first(/theme/i));
  expect(first(/^settings$/i)).toBeGreaterThan(first(/^notifications/i));
  expect(first(/like/i)).toBeGreaterThan(first(/^settings$/i));
  expect(first(/save for later/i)).toBeGreaterThan(first(/like/i));
});

it("reports the pressed state of toggles", async () => {
  serve({ displayName: "Ada", avatarTone: 1 });
  render(
    <ReaderShell handle="mira">
      <ArticleEngagement postId={postId} />
    </ReaderShell>,
  );
  const save = await screen.findByRole("button", { name: "Save for later" });
  await waitFor(() => expect(save).toBeEnabled());
  expect(save).toHaveAttribute("aria-pressed", "false");
  fireEvent.click(save);
  await waitFor(() =>
    expect(vi.mocked(fetch)).toHaveBeenCalledWith(
      `/api/me/bookmarks/${postId}`,
      expect.objectContaining({ method: "PUT" }),
    ),
  );
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(save).toHaveAttribute("aria-pressed", "true");
  const bell = screen.getByRole("button", { name: /^notifications/i });
  expect(bell).toHaveAttribute("aria-expanded", "false");
});
