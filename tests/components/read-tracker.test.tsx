// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ReadTracker } from "@/features/readership/ReadTracker";

const postId = "4d7c386b-809c-440b-b3e4-b45b793d50ae";
let visibility: "visible" | "hidden" = "visible";
let send: ReturnType<typeof vi.fn>;
let readAnswer = false;

function progressBodies() {
  return send.mock.calls
    .filter(([url]) => String(url).endsWith("/read-progress"))
    .map(([, init]) => JSON.parse(init.body as string));
}

beforeEach(() => {
  vi.useFakeTimers({
    toFake: [
      "setInterval",
      "clearInterval",
      "setTimeout",
      "clearTimeout",
      "requestAnimationFrame",
      "cancelAnimationFrame",
    ],
  });
  visibility = "visible";
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => visibility,
  });
  sessionStorage.clear();
  document.body.innerHTML = '<div data-read-target=""></div>';
  readAnswer = false;
  send = vi.fn((url: string) =>
    Promise.resolve(
      String(url).endsWith("/read-progress")
        ? Response.json({ read: readAnswer })
        : new Response(null, { status: 204 }),
    ),
  );
  vi.stubGlobal("fetch", send);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("records the view once, however often the page mounts", () => {
  const first = render(<ReadTracker postId={postId} />);
  first.unmount();
  render(<ReadTracker postId={postId} />);
  const views = send.mock.calls.filter(([url]) =>
    String(url).endsWith("/view"),
  );
  expect(views).toHaveLength(1);
});

it("pings after ten seconds of reading, then every thirty", () => {
  render(<ReadTracker postId={postId} />);
  vi.advanceTimersByTime(9000);
  expect(progressBodies()).toEqual([]);
  vi.advanceTimersByTime(1000);
  expect(progressBodies()).toEqual([{ scrollPercent: 0, activeSeconds: 10 }]);
  vi.advanceTimersByTime(29000);
  expect(progressBodies()).toHaveLength(1);
  vi.advanceTimersByTime(1000);
  expect(progressBodies()).toHaveLength(2);
  expect(progressBodies()[1]).toEqual({ scrollPercent: 0, activeSeconds: 30 });
  // A reader who stays three minutes sends 1 + 6 pings, not 36.
  vi.advanceTimersByTime(150_000);
  expect(progressBodies()).toHaveLength(7);
});

it("backs off to one ping a minute after five minutes of reading", () => {
  render(<ReadTracker postId={postId} />);
  vi.advanceTimersByTime(300_000);
  const atFiveMinutes = progressBodies().length;
  expect(atFiveMinutes).toBe(10); // 10 s, then every 30 s
  vi.advanceTimersByTime(300_000);
  // The next five minutes add 5 pings, not 10.
  expect(progressBodies().length - atFiveMinutes).toBe(5);
  // Even a tab left open for the full thirty minutes of active time stays modest.
  vi.advanceTimersByTime(30 * 60_000);
  expect(progressBodies().length).toBeLessThan(40);
});

it("stops reporting for good once the server says the article counts as read", async () => {
  readAnswer = true;
  render(<ReadTracker postId={postId} />);
  await vi.advanceTimersByTimeAsync(10_000);
  expect(progressBodies()).toHaveLength(1);
  await vi.advanceTimersByTimeAsync(10 * 60_000);
  expect(progressBodies()).toHaveLength(1);
});

it("sends what is pending when the reader leaves, even before the first ping", () => {
  const beacon = vi.fn().mockReturnValue(true);
  Object.defineProperty(navigator, "sendBeacon", {
    configurable: true,
    value: beacon,
  });
  render(<ReadTracker postId={postId} />);
  vi.advanceTimersByTime(4000);
  window.dispatchEvent(new Event("pagehide"));
  expect(beacon).toHaveBeenCalledTimes(1);
  const [, blob] = beacon.mock.calls[0];
  expect(blob).toBeInstanceOf(Blob);
});

it("counts time even when the window is visible but not the focused one", () => {
  vi.spyOn(document, "hasFocus").mockReturnValue(false);
  render(<ReadTracker postId={postId} />);
  vi.advanceTimersByTime(10_000);
  expect(progressBodies()[0]).toMatchObject({ activeSeconds: 10 });
});

it("adds no time while the tab is hidden", () => {
  render(<ReadTracker postId={postId} />);
  visibility = "hidden";
  vi.advanceTimersByTime(20000);
  expect(progressBodies()).toEqual([]);
});

it("stops counting after thirty minutes of active time", () => {
  render(<ReadTracker postId={postId} />);
  vi.advanceTimersByTime(30 * 60 * 1000);
  const sent = progressBodies().reduce((sum, b) => sum + b.activeSeconds, 0);
  expect(sent).toBeLessThanOrEqual(30 * 60);
  const before = progressBodies().length;
  vi.advanceTimersByTime(60_000);
  expect(progressBodies().length).toBe(before);
});

it("measures a burst of scroll events once per frame, not once per event", () => {
  const target = document.querySelector("[data-read-target]")!;
  const measure = vi.spyOn(target, "getBoundingClientRect");
  render(<ReadTracker postId={postId} />);
  measure.mockClear();
  for (let i = 0; i < 50; i++) window.dispatchEvent(new Event("scroll"));
  expect(measure).not.toHaveBeenCalled();
  vi.advanceTimersByTime(20);
  expect(measure).toHaveBeenCalledTimes(1);
});
