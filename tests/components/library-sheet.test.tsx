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
import { ReaderShell } from "@/features/reader/ReaderShell";

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn() }),
}));

const viewer = { displayName: "Ada", avatarTone: 1 };

function environment(phone: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: query.includes("max-width")
        ? phone
        : query.includes("hover: hover")
          ? !phone
          : false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    })),
  );
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL) => {
      const url = new URL(String(input), "http://localhost");
      if (url.pathname === "/api/auth/viewer")
        return Promise.resolve(Response.json({ viewer }));
      if (url.pathname === "/api/me/notifications/unread-count")
        return Promise.resolve(Response.json({ unread: 2 }));
      if (url.pathname === "/api/me/notifications")
        return Promise.resolve(
          Response.json({
            items: [],
            nextCursor: null,
            counts: { unread: 0, all: 0 },
            markAllThrough: "b.s",
          }),
        );
      if (url.pathname === "/api/me/bookmarks")
        return Promise.resolve(
          Response.json({
            items: [],
            nextCursor: null,
            counts: { all: 0, available: 0, unavailable: 0 },
          }),
        );
      return Promise.resolve(Response.json({}));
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
  window.scrollTo = vi.fn();
});
afterEach(() => vi.unstubAllGlobals());

function mount() {
  return render(
    <ReaderShell handle="mira">
      <article>
        <h1>The article</h1>
      </article>
    </ReaderShell>,
  );
}

const bellButton = () =>
  screen.findByRole("button", { name: "Notifications, 2 unread" });
const articleWrapper = () =>
  document.querySelector("[data-reader-article]") as HTMLElement;

async function openInboxOnLaptop() {
  const bell = await bellButton();
  fireEvent.click(bell);
  fireEvent.click(
    await screen.findByRole("button", { name: /open full inbox/i }),
  );
  return bell;
}

it("does not render a standalone Bookmarks button in the reader header", async () => {
  environment(false);
  mount();
  await bellButton();
  expect(screen.queryByRole("button", { name: "Bookmarks" })).toBeNull();
});

it("opens the full inbox as a sheet over the article at laptop width and closes with Escape", async () => {
  environment(false);
  mount();
  await openInboxOnLaptop();
  const sheet = await screen.findByRole("dialog", { name: "Inbox" });
  expect(
    within(sheet).getByRole("tablist", { name: /notification filter/i }),
  ).toBeInTheDocument();
  expect(articleWrapper()).not.toHaveAttribute("hidden");
  expect(screen.getByRole("heading", { name: "The article" })).toBeVisible();
  expect(
    within(sheet).queryByRole("button", { name: /back to article/i }),
  ).toBeNull();

  fireEvent.keyDown(sheet, { key: "Escape" });
  fireEvent(sheet, new Event("cancel", { cancelable: true }));
  await waitFor(() =>
    expect(screen.queryByRole("dialog", { name: "Inbox" })).toBeNull(),
  );
});

it("gives the sheet the dot-grid surface and a close button", async () => {
  environment(false);
  mount();
  await openInboxOnLaptop();
  const sheet = await screen.findByRole("dialog", { name: "Inbox" });
  expect(sheet).toHaveAttribute("data-surface", "dot-grid");
  fireEvent.click(within(sheet).getByRole("button", { name: /^close/i }));
  await waitFor(() =>
    expect(screen.queryByRole("dialog", { name: "Inbox" })).toBeNull(),
  );
});

it("opens the full inbox in the sheet from the bell popover at laptop width", async () => {
  environment(false);
  mount();
  await openInboxOnLaptop();
  const sheet = await screen.findByRole("dialog", { name: "Inbox" });
  expect(
    within(sheet).getByRole("tablist", { name: /notification filter/i }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("dialog", { name: "Notifications" })).toBeNull();
});

it("opens the inbox in place when the bell is tapped on a phone", async () => {
  environment(true);
  mount();
  fireEvent.click(await bellButton());
  const view = await screen.findByRole("region", { name: "Inbox" });
  expect(
    within(view).getByRole("tablist", { name: /notification filter/i }),
  ).toBeInTheDocument();
  expect(articleWrapper()).toHaveAttribute("hidden");
  expect(screen.queryByRole("dialog", { name: "Notifications" })).toBeNull();
  const back = within(view).getByRole("button", { name: /back to article/i });
  expect(back).toBeInTheDocument();
  // Icon only: the label is for assistive tech, not visible text.
  expect(back).toHaveTextContent("");
  expect(back.querySelector("svg")).not.toBeNull();
});

it("returns to the article at the same scroll position", async () => {
  environment(true);
  Object.defineProperty(window, "scrollY", { value: 480, configurable: true });
  mount();
  fireEvent.click(await bellButton());
  const view = await screen.findByRole("region", { name: "Inbox" });
  expect(window.scrollTo).toHaveBeenCalledWith(
    expect.objectContaining({ top: 0 }),
  );
  Object.defineProperty(window, "scrollY", { value: 0, configurable: true });
  fireEvent.click(
    within(view).getByRole("button", { name: /back to article/i }),
  );
  expect(articleWrapper()).not.toHaveAttribute("hidden");
  expect(screen.queryByRole("region", { name: "Inbox" })).toBeNull();
  await waitFor(() =>
    expect(window.scrollTo).toHaveBeenLastCalledWith(
      expect.objectContaining({ top: 480 }),
    ),
  );
});

it("lets Escape go back on a phone too", async () => {
  environment(true);
  mount();
  fireEvent.click(await bellButton());
  await screen.findByRole("region", { name: "Inbox" });
  fireEvent.keyDown(document, { key: "Escape" });
  await waitFor(() => expect(articleWrapper()).not.toHaveAttribute("hidden"));
});

it("never renders a bottom navigation bar", async () => {
  for (const phone of [true, false]) {
    environment(phone);
    const { unmount, container } = mount();
    await bellButton();
    // The header's own action group is a landmark; nothing else may be one.
    const header = screen.getByRole("banner");
    const outside = screen
      .queryAllByRole("navigation")
      .filter((nav) => !header.contains(nav));
    expect(outside).toEqual([]);
    expect(container.querySelector("[data-bottom-nav]")).toBeNull();
    unmount();
  }
});

it("offers neither Settings nor Inbox to a guest", async () => {
  environment(false);
  vi.mocked(fetch).mockImplementation(() =>
    Promise.resolve(Response.json({ viewer: null })),
  );
  mount();
  await waitFor(() =>
    expect(
      vi
        .mocked(fetch)
        .mock.calls.some(([url]) => String(url).includes("/api/auth/viewer")),
    ).toBe(true),
  );
  await act(async () => {});
  expect(screen.queryByRole("button", { name: "Bookmarks" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Settings" })).toBeNull();
  expect(screen.queryByRole("button", { name: /notifications/i })).toBeNull();
});
