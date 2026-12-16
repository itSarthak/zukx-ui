// @vitest-environment jsdom
import { StrictMode } from "react";
import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ReadTracker } from "@/features/readership/ReadTracker";

const postId = "4d7c386b-809c-440b-b3e4-b45b793d50ae";
const tracker = () => <ReadTracker postId={postId} thresholdSeconds={12} />;
const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
let visible: DocumentVisibilityState;
let prerendering: boolean;
let webdriver: boolean;

beforeEach(() => {
  sessionStorage.clear();
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "performance"] });
  visible = "visible";
  prerendering = false;
  webdriver = false;
  vi.spyOn(document, "visibilityState", "get").mockImplementation(
    () => visible,
  );
  Object.defineProperty(document, "prerendering", {
    configurable: true,
    get: () => prerendering,
  });
  Object.defineProperty(navigator, "webdriver", {
    configurable: true,
    get: () => webdriver,
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.querySelector("[data-read-target]")?.remove();
});

function setup(track = true, readStatus = 200, reason?: string) {
  let views = 0;
  const fetch = vi.fn(async (url: string, options: RequestInit) => {
    expect(options.method).toBe("POST");
    if (url.endsWith("/view")) {
      views += 1;
      return Response.json(
        track ? { track: true, start: `start-${views}` } : { track: false },
      );
    }
    return Response.json(
      { read: readStatus === 200, ...(reason ? { reason } : {}) },
      { status: readStatus },
    );
  });
  vi.stubGlobal("fetch", fetch);
  const target = document.createElement("article");
  target.setAttribute("data-read-target", "");
  document.body.appendChild(target);
  const measure = vi
    .spyOn(target, "getBoundingClientRect")
    .mockReturnValue({ top: 0, height: 900 } as DOMRect);
  return { fetch, measure };
}

it("reuses the view token across mounts and claims once after twelve visible seconds at depth", async () => {
  const { fetch, measure } = setup();
  measure.mockReturnValue({ top: 700, height: 900 } as DOMRect);
  const { unmount } = render(<StrictMode>{tracker()}</StrictMode>);
  await advance(0);
  expect(fetch).toHaveBeenCalledTimes(1);
  unmount();

  render(tracker());
  await advance(0);
  await advance(6000);
  visible = "hidden";
  document.dispatchEvent(new Event("visibilitychange"));
  await advance(60_000);
  expect(fetch).toHaveBeenCalledTimes(1);
  visible = "visible";
  document.dispatchEvent(new Event("visibilitychange"));
  await advance(6000);
  expect(fetch).toHaveBeenCalledTimes(1);
  measure.mockReturnValue({ top: 0, height: 900 } as DOMRect);
  await advance(1000);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(fetch.mock.calls[1][0]).toBe(`/api/posts/${postId}/read`);
  expect(fetch.mock.calls[1][1].keepalive).toBe(true);
  expect(JSON.parse(String(fetch.mock.calls[1][1].body))).toMatchObject({
    scrollPercent: 85,
    activeSeconds: 13,
    start: "start-1",
  });
  await advance(60_000);
  expect(fetch).toHaveBeenCalledTimes(2);
});

it("waits for prerender activation and stops when the view disables tracking", async () => {
  prerendering = true;
  const { fetch, measure } = setup(false);
  render(tracker());
  await advance(60_000);
  expect(fetch).not.toHaveBeenCalled();
  prerendering = false;
  document.dispatchEvent(new Event("prerenderingchange"));
  await advance(60_000);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(measure).not.toHaveBeenCalled();
});

it("ignores webdriver and does not retry a rejected read", async () => {
  webdriver = true;
  const { fetch } = setup(true, 422);
  const { unmount } = render(tracker());
  await advance(60_000);
  expect(fetch).not.toHaveBeenCalled();
  unmount();
  webdriver = false;
  const active = render(tracker());
  await advance(0);
  await advance(60_000);
  expect(fetch).toHaveBeenCalledTimes(2);
  active.unmount();
  render(tracker());
  await advance(60_000);
  expect(fetch).toHaveBeenCalledTimes(2);
});

it("caps visible time at thirty minutes and sends no claim on page exit", async () => {
  const { fetch, measure } = setup();
  const clock = vi.spyOn(performance, "now").mockReturnValue(0);
  measure.mockReturnValue({ top: 700, height: 900 } as DOMRect);
  render(tracker());
  await advance(0);
  clock.mockReturnValue(1_900_000);
  await advance(1000);
  window.dispatchEvent(new Event("pagehide"));
  expect(fetch).toHaveBeenCalledTimes(1);

  measure.mockReturnValue({ top: 0, height: 900 } as DOMRect);
  document.dispatchEvent(new Event("visibilitychange"));
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(JSON.parse(String(fetch.mock.calls[1][1].body)).activeSeconds).toBe(
    1800,
  );
});

it("keeps reading time and depth across a reload in the same tab", async () => {
  const { fetch, measure } = setup();
  measure.mockReturnValue({ top: 0, height: 900 } as DOMRect);
  const first = render(tracker());
  await advance(0);
  await advance(8000);
  first.unmount();
  expect(fetch).toHaveBeenCalledTimes(1);

  measure.mockReturnValue({ top: 700, height: 900 } as DOMRect);
  render(tracker());
  await advance(0);
  await advance(4000);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(JSON.parse(String(fetch.mock.calls[1][1].body))).toMatchObject({
    scrollPercent: 85,
    activeSeconds: 12,
    start: "start-1",
  });
});

it("gets a new token once when a claim is refused for its token, then counts again", async () => {
  const { fetch, measure } = setup(true, 422, "expired");
  measure.mockReturnValue({ top: 0, height: 900 } as DOMRect);
  render(tracker());
  await advance(0);
  await advance(12_000);
  expect(fetch.mock.calls.map(([url]) => url.split("/").at(-1))).toEqual([
    "view",
    "read",
    "view",
  ]);
  await advance(11_000);
  expect(fetch).toHaveBeenCalledTimes(3);
  await advance(1000);
  expect(fetch).toHaveBeenCalledTimes(4);
  expect(JSON.parse(String(fetch.mock.calls[3][1].body))).toMatchObject({
    activeSeconds: 12,
    start: "start-2",
  });
  await advance(60_000);
  expect(fetch).toHaveBeenCalledTimes(4);
});

it("tries the view again on the next load after it failed", async () => {
  const { fetch, measure } = setup();
  measure.mockReturnValue({ top: 0, height: 900 } as DOMRect);
  fetch.mockImplementationOnce(async () => new Response(null, { status: 503 }));
  const first = render(tracker());
  await advance(0);
  await advance(20_000);
  first.unmount();
  expect(fetch).toHaveBeenCalledTimes(1);

  render(tracker());
  await advance(0);
  expect(fetch.mock.calls.map(([url]) => url.split("/").at(-1))).toEqual([
    "view",
    "view",
  ]);
});
