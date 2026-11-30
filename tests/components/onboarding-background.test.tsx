// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { SetupFrame } from "@/features/onboarding/SetupFrame";

const tokens = readFileSync("src/shared/styles/designTokens.css", "utf8");
const halftoneTokens = Array.from(
  tokens.matchAll(/^\s*(--zukx-[\w-]*halftone[\w-]*):\s*([^;]+);/gm),
  ([, property, value]) => [property, value],
);

afterEach(() => {
  for (const [property] of halftoneTokens) {
    document.documentElement.style.removeProperty(property);
  }
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function animationEnvironment() {
  for (const [property, value] of halftoneTokens) {
    document.documentElement.style.setProperty(property, value);
  }
  const callbacks = new Map<number, FrameRequestCallback>();
  let nextId = 0;
  const request = vi.fn((callback: FrameRequestCallback) => {
    const id = ++nextId;
    callbacks.set(id, callback);
    return id;
  });
  const cancel = vi.fn((id: number) => callbacks.delete(id));
  const preference = Object.assign(new EventTarget(), { matches: false });
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => preference),
  );
  vi.stubGlobal("requestAnimationFrame", request);
  vi.stubGlobal("cancelAnimationFrame", cancel);

  return {
    callbacks,
    preference,
    advance(now: number) {
      const frame = Array.from(callbacks.values());
      callbacks.clear();
      frame.forEach((callback) => callback(now));
    },
  };
}

it("uses the prototype halftone geometry, animates the waves, and respects theme and motion preferences", () => {
  const { advance, callbacks, preference } = animationEnvironment();
  const { container, unmount } = render(
    <SetupFrame>
      <main>Setup</main>
    </SetupFrame>,
  );
  const background = container.querySelector("svg[viewBox='0 0 1920 1080']");
  expect(background).toHaveAttribute("preserveAspectRatio", "xMidYMid slice");
  expect(background).toHaveAttribute("aria-hidden", "true");
  const paths = [...background!.querySelectorAll("path")];
  expect(paths).toHaveLength(32);

  const initial = paths.map((path) => path.getAttribute("d")).join("");
  expect(initial.match(/M/g)).toHaveLength(9916);
  advance(0);
  advance(50);
  expect(paths.map((path) => path.getAttribute("d")).join("")).not.toBe(
    initial,
  );

  fireEvent.click(screen.getByRole("button", { name: "Switch to dark theme" }));
  expect(background!.closest("[data-theme]")).toHaveAttribute(
    "data-theme",
    "dark",
  );

  preference.matches = true;
  preference.dispatchEvent(new Event("change"));
  expect(callbacks.size).toBe(0);
  expect(paths.map((path) => path.getAttribute("d")).join("")).toBe(initial);

  preference.matches = false;
  preference.dispatchEvent(new Event("change"));
  expect(callbacks.size).toBe(1);
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  document.dispatchEvent(new Event("visibilitychange"));
  expect(callbacks.size).toBe(0);

  hidden.mockReturnValue(false);
  document.dispatchEvent(new Event("visibilitychange"));
  expect(callbacks.size).toBe(1);
  unmount();
  expect(callbacks.size).toBe(0);
});

it("uses the guided sample surface without the monochrome halftone", () => {
  animationEnvironment();
  const { container } = render(
    <SetupFrame sample>
      <main>Sample</main>
    </SetupFrame>,
  );
  expect(
    container.querySelector("[data-zukx-surface='sample-onboarding']"),
  ).toBeInTheDocument();
  expect(
    container.querySelector("svg[preserveAspectRatio='xMidYMid slice']"),
  ).toBeNull();
});
