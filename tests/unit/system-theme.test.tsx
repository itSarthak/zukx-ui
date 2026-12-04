// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ReaderShell } from "@/features/reader/ReaderShell";
import {
  setWorkspaceAppearance,
  useWorkspaceAppearance,
} from "@/shared/workspace-appearance";

function mockMatchMedia(initialDark: boolean) {
  let matches = initialDark;
  const listeners = new Set<(event: MediaQueryListEvent) => void>();

  const matchMedia = vi.fn().mockImplementation((query: string) => ({
    get matches() {
      return query === "(prefers-color-scheme: dark)" ? matches : false;
    },
    media: query,
    onchange: null,
    addEventListener: (
      type: string,
      listener: (event: MediaQueryListEvent) => void,
    ) => {
      if (type === "change") listeners.add(listener);
    },
    removeEventListener: (
      type: string,
      listener: (event: MediaQueryListEvent) => void,
    ) => {
      if (type === "change") listeners.delete(listener);
    },
    dispatchEvent: () => true,
  }));

  vi.stubGlobal("matchMedia", matchMedia);

  return {
    setDark(nextDark: boolean) {
      matches = nextDark;
      const event = { matches: nextDark } as MediaQueryListEvent;
      for (const listener of listeners) listener(event);
    },
  };
}

function AppearanceProbe() {
  const { theme, palette } = useWorkspaceAppearance();
  return <div data-testid="probe" data-theme={theme} data-palette={palette} />;
}

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

it("defaults workspace appearance to dark or light based on system theme and reacts to changes", async () => {
  const media = mockMatchMedia(true);
  render(<AppearanceProbe />);

  const probe = screen.getByTestId("probe");
  expect(probe).toHaveAttribute("data-theme", "dark");

  await act(async () => {
    media.setDark(false);
  });
  expect(probe).toHaveAttribute("data-theme", "light");

  await act(async () => {
    setWorkspaceAppearance("palette", "green");
  });
  expect(probe).toHaveAttribute("data-palette", "green");

  await act(async () => {
    media.setDark(true);
  });
  expect(probe).toHaveAttribute("data-theme", "dark");

  await act(async () => {
    setWorkspaceAppearance("theme", "light");
  });
  expect(probe).toHaveAttribute("data-theme", "light");

  await act(async () => {
    media.setDark(false);
    media.setDark(true);
  });
  expect(probe).toHaveAttribute("data-theme", "light");
});

it("defaults ReaderShell to dark when system prefers dark and vice versa", async () => {
  const media = mockMatchMedia(true);
  const { container } = render(
    <ReaderShell handle="fieldnotes">
      <p>Content</p>
    </ReaderShell>,
  );

  const surface = container.querySelector('[data-zukx-surface="workspace"]');
  expect(surface).toHaveAttribute("data-theme", "dark");
  expect(
    screen.getByRole("button", { name: "Use light theme" }),
  ).toBeInTheDocument();

  await act(async () => {
    media.setDark(false);
  });
  expect(surface).toHaveAttribute("data-theme", "light");
  expect(
    screen.getByRole("button", { name: "Use dark theme" }),
  ).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Use dark theme" }));
  expect(surface).toHaveAttribute("data-theme", "dark");
});
