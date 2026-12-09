// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NotificationBell } from "@/features/engagement/components/NotificationBell";
import { createNotificationLiveStore } from "@/features/engagement/state/notification-live-store";

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

function hover(canHover: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: query.includes("hover: hover") ? canHover : false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    })),
  );
}

function liveStore(unread: number) {
  return createNotificationLiveStore({
    api: {
      unreadCount: vi.fn().mockResolvedValue({ unread }),
      realtimeToken: vi.fn(),
    },
    connect: vi.fn(),
    configured: false,
  });
}

const emptyPage = {
  items: [],
  nextCursor: null,
  counts: { unread: 0, all: 0 },
  markAllThrough: "b.s",
};

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.resolve(Response.json(emptyPage))),
  );
  hover(true);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const bell = () => screen.getByRole("button", { name: /^notifications/i });
const writes = () =>
  vi
    .mocked(fetch)
    .mock.calls.filter(
      ([, init]) => ((init as RequestInit)?.method ?? "GET") !== "GET",
    );

async function mount(unread = 3) {
  const store = liveStore(unread);
  render(<NotificationBell store={store} onNavigate={vi.fn()} />);
  await waitFor(() => expect(store.getSnapshot().unread).toBe(unread));
  return store;
}

it("shows the unread count on the badge and in the accessible name", async () => {
  await mount(3);
  expect(bell()).toHaveAccessibleName("Notifications, 3 unread");
  expect(
    screen.getByText("3", { selector: "[data-badge]" }),
  ).toBeInTheDocument();
});

it("caps the badge at 9+ while the accessible name keeps the real count", async () => {
  await mount(250);
  expect(screen.getByText("9+")).toBeInTheDocument();
  expect(bell()).toHaveAccessibleName("Notifications, 250 unread");
});

it("shows exactly 9 but folds 10 into 9+", async () => {
  await mount(9);
  expect(
    screen.getByText("9", { selector: "[data-badge]" }),
  ).toBeInTheDocument();
  cleanup();
  await mount(10);
  expect(screen.getByText("9+")).toBeInTheDocument();
});

it("has no badge and a plain name when nothing is unread", async () => {
  await mount(0);
  expect(bell()).toHaveAccessibleName("Notifications");
  expect(document.querySelector("[data-badge]")).toBeNull();
});

it("opens after about 150 ms of hover on a hover-capable pointer and closes on leave", async () => {
  await mount();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  fireEvent.pointerEnter(bell(), { pointerType: "mouse" });
  act(() => void vi.advanceTimersByTime(100));
  expect(screen.queryByRole("dialog")).toBeNull();
  act(() => void vi.advanceTimersByTime(80));
  expect(
    screen.getByRole("dialog", { name: "Notifications" }),
  ).toBeInTheDocument();
  expect(bell()).toHaveAttribute("aria-expanded", "true");
  fireEvent.pointerLeave(bell(), { pointerType: "mouse" });
  act(() => void vi.advanceTimersByTime(400));
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("a brief pass of the pointer does not open it", async () => {
  await mount();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  fireEvent.pointerEnter(bell(), { pointerType: "mouse" });
  act(() => void vi.advanceTimersByTime(60));
  fireEvent.pointerLeave(bell(), { pointerType: "mouse" });
  act(() => void vi.advanceTimersByTime(500));
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("stays open while the pointer is over the popover", async () => {
  await mount();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  fireEvent.pointerEnter(bell(), { pointerType: "mouse" });
  act(() => void vi.advanceTimersByTime(200));
  const popover = screen.getByRole("dialog");
  fireEvent.pointerLeave(bell(), { pointerType: "mouse" });
  fireEvent.pointerEnter(popover, { pointerType: "mouse" });
  act(() => void vi.advanceTimersByTime(600));
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  fireEvent.pointerLeave(popover, { pointerType: "mouse" });
  act(() => void vi.advanceTimersByTime(600));
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("opens on keyboard focus on a hover-capable pointer", async () => {
  await mount();
  fireEvent.focus(bell());
  expect(await screen.findByRole("dialog")).toBeInTheDocument();
});

it("click pins a hover-opened popover and a second click closes it", async () => {
  await mount();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  fireEvent.pointerEnter(bell(), { pointerType: "mouse" });
  act(() => void vi.advanceTimersByTime(200));
  fireEvent.click(bell());
  fireEvent.pointerLeave(bell(), { pointerType: "mouse" });
  act(() => void vi.advanceTimersByTime(600));
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  fireEvent.click(bell());
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("toggles on click and ignores hover and focus on touch-only devices", async () => {
  hover(false);
  await mount();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  fireEvent.pointerEnter(bell(), { pointerType: "touch" });
  fireEvent.focus(bell());
  act(() => void vi.advanceTimersByTime(500));
  expect(screen.queryByRole("dialog")).toBeNull();
  fireEvent.click(bell());
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  fireEvent.click(bell());
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("is a real button so Enter and Space activate it", async () => {
  await mount();
  expect(bell().tagName).toBe("BUTTON");
  expect(bell()).toHaveAttribute("aria-haspopup", "dialog");
});

it("closes on Escape and returns focus to the bell", async () => {
  hover(false);
  await mount();
  fireEvent.click(bell());
  const dialog = await screen.findByRole("dialog");
  fireEvent.keyDown(dialog, { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(bell());
});

it("closes when clicking outside a pinned popover", async () => {
  hover(false);
  await mount();
  fireEvent.click(bell());
  await screen.findByRole("dialog");
  fireEvent.pointerDown(document.body);
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("never changes read state by hovering, focusing, or opening", async () => {
  await mount();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  fireEvent.pointerEnter(bell(), { pointerType: "mouse" });
  act(() => void vi.advanceTimersByTime(200));
  fireEvent.focus(bell());
  fireEvent.click(bell());
  fireEvent.click(bell());
  expect(writes()).toHaveLength(0);
});

it("tells the live store when the inbox opens and closes", async () => {
  hover(false);
  const store = await mount();
  fireEvent.click(bell());
  expect(store.getSnapshot().inboxOpen).toBe(true);
  fireEvent.click(bell());
  expect(store.getSnapshot().inboxOpen).toBe(false);
});

it("stops the live store when the bell unmounts (sign-out)", async () => {
  const store = liveStore(1);
  const stop = vi.spyOn(store, "stop");
  const { unmount } = render(
    <NotificationBell store={store} onNavigate={vi.fn()} />,
  );
  unmount();
  expect(stop).toHaveBeenCalled();
});
