// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { BookmarkButton } from "@/features/engagement/components/BookmarkButton";
import { AuthGateProvider } from "@/features/engagement/state/auth-gate";
import { ViewerProvider } from "@/features/engagement/state/ViewerProvider";

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn() }),
}));

const postId = "4d7c386b-809c-440b-b3e4-b45b793d50ae";
const viewer = { displayName: "Ada", avatarTone: 1 } as const;

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
  vi.mocked(toast).mockClear();
  vi.mocked(toast.error).mockClear();
});
afterEach(() => vi.unstubAllGlobals());

function mount(options: { saved?: boolean; guest?: boolean } = {}) {
  render(
    <ViewerProvider initialViewer={options.guest ? null : viewer}>
      <AuthGateProvider>
        <BookmarkButton postId={postId} saved={options.saved ?? false} />
      </AuthGateProvider>
    </ViewerProvider>,
  );
  return screen.getByRole("button", { name: /save|saved/i });
}

const calls = () =>
  vi
    .mocked(fetch)
    .mock.calls.map(([url, init]) => [
      new URL(String(url), "http://localhost").pathname,
      (init as RequestInit).method,
    ]);

it("is a toggle button that reflects the saved state", () => {
  const unsaved = mount();
  expect(unsaved).toHaveAttribute("aria-pressed", "false");
  expect(unsaved).toHaveAccessibleName("Save for later");
});

it("shows the amber saved state and says what happened", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(Response.json({ bookmarked: true })),
  );
  const button = mount();
  fireEvent.click(button);
  expect(button).toHaveAttribute("aria-pressed", "true");
  expect(button).toHaveAttribute("data-saved", "true");
  expect(button).toHaveAccessibleName("Save for later");
  expect(button).toHaveTextContent("Saved");
  await waitFor(() => {
    expect(calls()).toEqual([["/api/me/bookmarks/" + postId, "PUT"]]);
    expect(toast).toHaveBeenCalledWith("Saved to your bookmarks");
  });
});

it("unsaves with DELETE and confirms", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(Response.json({ bookmarked: false })),
  );
  const button = mount({ saved: true });
  expect(button).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(button);
  expect(button).toHaveAttribute("aria-pressed", "false");
  await waitFor(() => {
    expect(calls()).toEqual([["/api/me/bookmarks/" + postId, "DELETE"]]);
    expect(toast).toHaveBeenCalledWith("Removed from your bookmarks");
  });
});

it("rolls back and explains when saving fails", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(Response.json({ code: "x" }, { status: 502 })),
  );
  const button = mount();
  fireEvent.click(button);
  await waitFor(() => expect(button).toHaveAttribute("aria-pressed", "false"));
  expect(toast.error).toHaveBeenCalledWith(
    expect.stringMatching(/couldn.t update your bookmark/i),
  );
});

it("explains a rate limit", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue(
        Response.json(
          { code: "RATE_LIMITED" },
          { status: 429, headers: { "retry-after": "20" } },
        ),
      ),
  );
  const button = mount();
  fireEvent.click(button);
  await waitFor(() =>
    expect(toast.error).toHaveBeenCalledWith(
      expect.stringMatching(/too quickly/i),
    ),
  );
});

it("opens the sign-in gate with the bookmark intent for a guest and sends nothing", async () => {
  vi.stubGlobal("fetch", vi.fn());
  const button = mount({ guest: true });
  fireEvent.click(button);
  const dialog = await screen.findByRole("dialog");
  expect(dialog).toHaveAccessibleName("Save for later");
  expect(dialog).toHaveAttribute("data-intent", "bookmark");
  expect(fetch).not.toHaveBeenCalled();
  expect(button).toHaveAttribute("aria-pressed", "false");
});
