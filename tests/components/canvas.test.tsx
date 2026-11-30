// @vitest-environment jsdom
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Canvas } from "@/features/canvas/Canvas";
import { blockTypes } from "@/features/canvas/blocks/block-registry";
import { postFixture } from "../fixtures/author-publishing";

const { openPosts } = vi.hoisted(() => ({ openPosts: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: openPosts }) }));

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
});

it("inserts Text directly and exposes the 17 types through the searchable slash picker", () => {
  render(<Canvas post={{ ...postFixture, blocks: [...postFixture.blocks] }} />);
  fireEvent.click(screen.getByRole("button", { name: "Add a box" }));
  expect(screen.getAllByRole("textbox", { name: "Text" })).toHaveLength(2);
  fireEvent.change(screen.getAllByRole("textbox", { name: "Text" })[1], {
    target: { value: "/" },
  });
  const picker = screen.getByRole("listbox", { name: "Block types" });
  expect(within(picker).getAllByRole("option")).toHaveLength(17);
  expect(blockTypes).toHaveLength(17);
  const search = screen.getByRole("searchbox", { name: "Find a block" });
  fireEvent.change(search, { target: { value: "table" } });
  fireEvent.keyDown(search, { key: "Enter" });
  expect(screen.getAllByRole("textbox", { name: /^Row / })).toHaveLength(9);
  fireEvent.click(screen.getByRole("button", { name: "Add row" }));
  expect(screen.getAllByRole("textbox", { name: /^Row / })).toHaveLength(12);
  fireEvent.click(screen.getByRole("button", { name: "Undo" }));
  expect(screen.getAllByRole("textbox", { name: /^Row / })).toHaveLength(9);
});

it("keeps author-only text out of the count and provides the appearance controls", () => {
  const post = {
    ...postFixture,
    blocks: [
      { ...postFixture.blocks[0], text: "Two words" },
      { id: "private", type: "private-note" as const, text: "Author only" },
    ],
  };
  render(<Canvas post={post} />);
  expect(screen.getByText("2 words")).toBeInTheDocument();
  const palette = screen.getByLabelText("Palette");
  fireEvent.change(palette, { target: { value: "blue" } });
  expect(palette.closest("[data-zukx-surface]")).toHaveAttribute(
    "data-palette",
    "blue",
  );
  const block = screen.getByRole("textbox", { name: "Private note" });
  fireEvent.keyDown(block, { key: "ArrowUp", altKey: true });
  expect(
    screen
      .getAllByRole("textbox")
      .map((field) => field.getAttribute("aria-label")),
  ).toEqual(["Post title", "Private note", "Text"]);
});

it("keeps the original image on upload failure and uses the authorized route after replacement", async () => {
  const oldAsset = "fd360d1d-4903-4d2a-9874-b1252c283c83";
  const newAsset = "fd360d1d-4903-4d2a-9874-b1252c283c84";
  const send = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 422 }))
    .mockResolvedValueOnce(Response.json({ id: newAsset }));
  vi.stubGlobal("fetch", send);
  render(
    <Canvas
      post={{
        ...postFixture,
        blocks: [
          { id: "image", type: "image", alt: "A diagram", assetId: oldAsset },
        ],
      }}
    />,
  );
  const file = new File(["content"], "image.png", { type: "image/png" });
  const replace = screen.getByLabelText("Replace image");
  fireEvent.change(replace, { target: { files: [file] } });
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "We couldn’t upload this image",
  );
  expect(screen.getByRole("img", { name: "A diagram" })).toHaveAttribute(
    "src",
    "/api/me/assets/" + oldAsset + "/content",
  );
  fireEvent.change(replace, { target: { files: [file] } });
  await waitFor(() =>
    expect(screen.getByRole("img", { name: "A diagram" })).toHaveAttribute(
      "src",
      "/api/me/assets/" + newAsset + "/content",
    ),
  );
  expect(send).toHaveBeenCalledWith(
    "/api/me/assets",
    expect.objectContaining({ method: "POST" }),
  );
});

it("formats selected text with the keyboard and can undo it", async () => {
  render(
    <Canvas
      post={{
        ...postFixture,
        blocks: [{ ...postFixture.blocks[0], text: "Bold words" }],
      }}
    />,
  );
  const field = screen.getByRole("textbox", {
    name: "Text",
  }) as HTMLTextAreaElement;
  fireEvent.focus(field);
  field.setSelectionRange(0, 4);
  fireEvent.keyDown(field, { key: "b", ctrlKey: true });
  fireEvent.blur(field);
  expect(screen.getByText("Bold").tagName).toBe("STRONG");
  fireEvent.click(screen.getByRole("button", { name: "Undo" }));
  expect(await screen.findByRole("textbox", { name: "Text" })).toHaveValue(
    "Bold words",
  );
});
