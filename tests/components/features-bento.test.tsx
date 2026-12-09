// @vitest-environment jsdom
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Canvas } from "@/features/canvas/Canvas";
import { PostsDashboard } from "@/features/posts/PostsDashboard";
import { postFixture } from "../fixtures/author-publishing";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

beforeEach(() => {
  push.mockReset();
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
});

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("ships all Bento feature images in public/images/bento", () => {
  for (const name of [
    "bento-hero-studio.jpg",
    "bento-blocks-craft.jpg",
    "bento-reader-wall.jpg",
    "bento-themes-palettes.jpg",
    "bento-outline.jpg",
    "bento-publish.jpg",
  ]) {
    expect(
      existsSync(resolve(process.cwd(), "public/images/bento", name)),
    ).toBe(true);
  }
});

it("opens the Bento Features modal from Dashboard Help and switches isolated Write, Preview, and Skip flow states", async () => {
  render(<PostsDashboard posts={[]} handle="mira" />);

  fireEvent.click(screen.getByRole("button", { name: "Settings" }));
  fireEvent.click(screen.getByRole("tab", { name: "Help" }));
  fireEvent.click(screen.getByRole("button", { name: "Features" }));

  const dialog = screen.getByRole("dialog", { name: "ZUKX Features" });
  expect(
    within(dialog).getByRole("heading", {
      name: "ZUKX Makes Publishing Effortless",
    }),
  ).toBeInTheDocument();
  expect(within(dialog).getByText("17")).toBeInTheDocument();
  expect(within(dialog).getByText("Modular Blocks")).toBeInTheDocument();
  expect(
    within(dialog).getByText("Draft calmly on a blank canvas"),
  ).toBeInTheDocument();

  fireEvent.click(within(dialog).getByRole("tab", { name: "Preview" }));
  expect(
    within(dialog).getByText("See what readers will see"),
  ).toBeInTheDocument();

  fireEvent.click(within(dialog).getByRole("tab", { name: "Skip" }));
  expect(
    within(dialog).getByText("Skip straight to your workspace"),
  ).toBeInTheDocument();

  // Interactive palette hub & privacy snapshot toggle respond to clicks
  fireEvent.click(within(dialog).getByRole("button", { name: "Forest Green" }));
  expect(within(dialog).getByText("Forest Green")).toBeInTheDocument();

  fireEvent.click(within(dialog).getByRole("button", { name: "Public wall" }));
  expect(
    within(dialog).getByRole("button", { name: "Private wall" }),
  ).toBeInTheDocument();

  // Can launch guided tour directly from inside the Features modal
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Start guided tour" }),
  );
  await waitFor(() =>
    expect(
      screen.getByRole("dialog", { name: "Create your first blog" }),
    ).toBeInTheDocument(),
  );
});

it("opens the Bento Features modal from Canvas Help", () => {
  render(<Canvas post={{ ...postFixture, blocks: [...postFixture.blocks] }} />);

  fireEvent.click(screen.getByRole("button", { name: "Help" }));
  fireEvent.click(screen.getByRole("button", { name: "Features" }));

  const dialog = screen.getByRole("dialog", { name: "ZUKX Features" });
  expect(
    within(dialog).getByRole("region", { name: "ZUKX application features" }),
  ).toBeInTheDocument();
});
