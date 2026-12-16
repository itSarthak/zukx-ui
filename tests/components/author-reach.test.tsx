// @vitest-environment jsdom
import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ArticleEngagement } from "@/features/engagement/components/ArticleEngagement";
import { ReaderShell } from "@/features/reader/ReaderShell";

vi.mock("emoji-picker-element", () => ({}));
vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn() }),
}));

const postId = "4d7c386b-809c-440b-b3e4-b45b793d50ae";
let isAuthor = true;
let readership: Record<string, unknown> = {};

beforeEach(() => {
  isAuthor = true;
  readership = { uniqueViews: 1248, reads: 412 };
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
    vi.fn((input: RequestInfo | URL) => {
      const path = new URL(String(input), "http://localhost").pathname;
      const body = path.endsWith("/readership")
        ? readership
        : path === "/api/auth/viewer"
          ? { viewer: { displayName: "Mira", avatarTone: 1 } }
          : path.endsWith("/engagement")
            ? {
                likeCount: 28,
                commentCount: 33,
                viewer: { liked: false, bookmarked: false, isAuthor },
              }
            : path.endsWith("/comments")
              ? { items: [], nextCursor: null }
              : {};
      return Promise.resolve(Response.json(body));
    }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  setVisibility("visible");
});

function mount() {
  return render(
    <ReaderShell handle="mira">
      <ArticleEngagement postId={postId} />
    </ReaderShell>,
  );
}

it("shows the author their views and reads at the end of the engagement bar", async () => {
  mount();
  const reach = await screen.findByLabelText(
    "1248 unique views, 412 reads. Only you can see this.",
  );
  expect(reach.textContent).toBe("1,248 views · 412 reads");
});

it("uses the singular for a single view or read", async () => {
  readership = { uniqueViews: 1, reads: 1 };
  mount();
  const reach = await screen.findByLabelText(
    "1 unique view, 1 read. Only you can see this.",
  );
  expect(reach.textContent).toBe("1 view · 1 read");
});

function readershipCalls() {
  return (
    fetch as unknown as { mock: { calls: unknown[][] } }
  ).mock.calls.filter(([url]) => String(url).endsWith("/readership")).length;
}

function setVisibility(state: "visible" | "hidden") {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => state,
  });
}

it("follows along: asks again every minute while the tab is visible", async () => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  try {
    setVisibility("visible");
    mount();
    await screen.findByLabelText(/1248 unique views, 412 reads/);
    expect(readershipCalls()).toBe(1);

    readership = { uniqueViews: 1300, reads: 430 };
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    const updated = await screen.findByLabelText(
      /1300 unique views, 430 reads/,
    );
    expect(updated.textContent).toBe("1,300 views · 430 reads");
    expect(readershipCalls()).toBe(2);
  } finally {
    vi.useRealTimers();
  }
});

it("does not ask while the tab is hidden, and asks as soon as it is visible again", async () => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  try {
    setVisibility("visible");
    mount();
    await screen.findByLabelText(/1248 unique views, 412 reads/);

    setVisibility("hidden");
    act(() => {
      vi.advanceTimersByTime(5 * 60_000);
    });
    expect(readershipCalls()).toBe(1);

    readership = { uniqueViews: 1400, reads: 500 };
    setVisibility("visible");
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await screen.findByLabelText(/1400 unique views, 500 reads/);
    expect(readershipCalls()).toBe(2);
  } finally {
    vi.useRealTimers();
  }
});

it("stops asking once the article is left", async () => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  try {
    setVisibility("visible");
    const view = mount();
    await screen.findByLabelText(/1248 unique views, 412 reads/);
    view.unmount();
    act(() => {
      vi.advanceTimersByTime(10 * 60_000);
    });
    expect(readershipCalls()).toBe(1);
  } finally {
    vi.useRealTimers();
  }
});

it("shows readers nothing about reads", async () => {
  isAuthor = false;
  readership = { uniqueViews: 1248 };
  mount();
  await screen.findByRole("group", { name: "Article engagement" });
  await waitFor(() =>
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining("/engagement"),
      expect.anything(),
    ),
  );
  expect(screen.queryByText(/reads/)).toBeNull();
  expect(
    (fetch as unknown as { mock: { calls: unknown[][] } }).mock.calls.some(
      ([url]) => String(url).endsWith("/readership"),
    ),
  ).toBe(false);
});

it("stays quiet when the author's counts cannot be loaded", async () => {
  readership = { error: true };
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL) => {
      const path = new URL(String(input), "http://localhost").pathname;
      if (path.endsWith("/readership"))
        return Promise.resolve(new Response("{}", { status: 500 }));
      return Promise.resolve(
        Response.json(
          path.endsWith("/engagement")
            ? {
                likeCount: 1,
                commentCount: 0,
                viewer: { liked: false, bookmarked: false, isAuthor: true },
              }
            : path.endsWith("/comments")
              ? { items: [], nextCursor: null }
              : {},
        ),
      );
    }),
  );
  mount();
  await screen.findByRole("group", { name: "Article engagement" });
  await waitFor(() => expect(fetch).toHaveBeenCalled());
  expect(screen.queryByText(/views/)).toBeNull();
});
