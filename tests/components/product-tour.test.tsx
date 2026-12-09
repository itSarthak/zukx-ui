// @vitest-environment jsdom
import { StrictMode } from "react";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Canvas } from "@/features/canvas/Canvas";
import { PostsDashboard } from "@/features/posts/PostsDashboard";
import {
  isProductTourPending,
  markProductTourPending,
} from "@/shared/ui/product-tour";
import { postFixture } from "../fixtures/author-publishing";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

function mockMatchMedia() {
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

beforeEach(() => {
  push.mockReset();
  mockMatchMedia();
});

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("auto-starts the 5-step Spotlight Product Tour on first dashboard visit after onboarding and supports Back, Next, and Finish", async () => {
  render(<PostsDashboard posts={[]} handle="mira" startTour />);

  const dialog = await screen.findByRole("dialog", {
    name: "Create your first blog",
  });
  expect(within(dialog).getByText("1 of 5")).toBeInTheDocument();
  expect(within(dialog).getByRole("button", { name: "Skip" })).toBeVisible();
  expect(within(dialog).getByRole("button", { name: "Back" })).toBeVisible();
  expect(within(dialog).getByRole("button", { name: "Next" })).toBeVisible();
  await waitFor(() =>
    expect(document.querySelector(".driver-overlay")).toBeInTheDocument(),
  );

  // Step 1 -> Step 2 -> back to Step 1
  fireEvent.click(within(dialog).getByRole("button", { name: "Next" }));
  await waitFor(() => expect(screen.getByText("2 of 5")).toBeInTheDocument());
  expect(
    screen.getByRole("dialog", { name: "Preview & share your wall" }),
  ).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  await waitFor(() => expect(screen.getByText("1 of 5")).toBeInTheDocument());

  // Advance through all 5 steps and finish
  for (const expectedStep of ["2 of 5", "3 of 5", "4 of 5", "5 of 5"]) {
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() =>
      expect(screen.getByText(expectedStep)).toBeInTheDocument(),
    );
  }

  expect(screen.queryByRole("button", { name: "Skip" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Finish" }));

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(isProductTourPending("mira", "dashboard")).toBe(false);
});

it("auto-starts the Canvas Spotlight Tour on the user's first Canvas visit after onboarding and only once", async () => {
  markProductTourPending("mira");

  const dashboard = render(
    <PostsDashboard posts={[]} handle="mira" startTour />,
  );
  const dashDialog = await screen.findByRole("dialog", {
    name: "Create your first blog",
  });
  fireEvent.click(within(dashDialog).getByRole("button", { name: "Skip" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  dashboard.unmount();

  expect(isProductTourPending("mira", "dashboard")).toBe(false);
  expect(isProductTourPending("mira", "canvas")).toBe(true);

  const firstCanvas = render(
    <Canvas
      post={{ ...postFixture, blocks: [...postFixture.blocks] }}
      authorHandle="mira"
    />,
  );
  const canvasDialog = await screen.findByRole("dialog", {
    name: "Write with structured blocks",
  });
  expect(within(canvasDialog).getByText("1 of 5")).toBeInTheDocument();
  fireEvent.click(within(canvasDialog).getByRole("button", { name: "Skip" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  firstCanvas.unmount();

  expect(isProductTourPending("mira", "canvas")).toBe(false);

  // Subsequent Canvas visit should not auto-start the tour
  render(
    <Canvas
      post={{ ...postFixture, blocks: [...postFixture.blocks] }}
      authorHandle="mira"
    />,
  );
  await act(async () => {
    await Promise.resolve();
  });
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("auto-starts both Dashboard and Canvas tours under React StrictMode", async () => {
  markProductTourPending("strict-user");

  const dash = render(
    <StrictMode>
      <PostsDashboard posts={[]} handle="strict-user" startTour />
    </StrictMode>,
  );
  const dashDialog = await screen.findByRole("dialog", {
    name: "Create your first blog",
  });
  expect(within(dashDialog).getByText("1 of 5")).toBeInTheDocument();
  fireEvent.click(within(dashDialog).getByRole("button", { name: "Skip" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  dash.unmount();

  render(
    <StrictMode>
      <Canvas
        post={{ ...postFixture, blocks: [...postFixture.blocks] }}
        authorHandle="strict-user"
      />
    </StrictMode>,
  );
  const canvasDialog = await screen.findByRole("dialog", {
    name: "Write with structured blocks",
  });
  expect(within(canvasDialog).getByText("1 of 5")).toBeInTheDocument();
});

it("supports Skip during the dashboard tour and replaying the tour from Help", async () => {
  const { unmount } = render(
    <PostsDashboard posts={[]} handle="mira" startTour />,
  );

  const firstDialog = await screen.findByRole("dialog", {
    name: "Create your first blog",
  });
  fireEvent.click(within(firstDialog).getByRole("button", { name: "Skip" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  unmount();

  // Revisit without startTour: should stay closed until Help -> Product tour is clicked
  render(<PostsDashboard posts={[]} handle="mira" />);
  await act(async () => {
    await Promise.resolve();
  });
  expect(screen.queryByRole("dialog")).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Settings" }));
  fireEvent.click(screen.getByRole("tab", { name: "Help" }));
  fireEvent.click(screen.getByRole("button", { name: "Product tour" }));

  const replayed = await screen.findByRole("dialog", {
    name: "Create your first blog",
  });
  expect(within(replayed).getByText("1 of 5")).toBeInTheDocument();
});

it("launches the 5-step Canvas Spotlight Tour from Canvas Help -> Product tour", async () => {
  render(<Canvas post={{ ...postFixture, blocks: [...postFixture.blocks] }} />);

  fireEvent.click(screen.getByRole("button", { name: "Help" }));
  fireEvent.click(screen.getByRole("button", { name: "Product tour" }));

  const dialog = await screen.findByRole("dialog", {
    name: "Write with structured blocks",
  });
  expect(within(dialog).getByText("1 of 5")).toBeInTheDocument();
  expect(within(dialog).getByRole("button", { name: "Skip" })).toBeVisible();

  fireEvent.click(within(dialog).getByRole("button", { name: "Next" }));
  await waitFor(() =>
    expect(
      screen.getByRole("dialog", { name: "Format & organize" }),
    ).toBeInTheDocument(),
  );
  expect(screen.getByText("2 of 5")).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Skip" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});
