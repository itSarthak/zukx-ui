// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Canvas } from "@/features/canvas/Canvas";
import { recoveryKey } from "@/features/canvas/persistence/recovery";
import { postFixture } from "../fixtures/author-publishing";

const { openPosts } = vi.hoisted(() => ({ openPosts: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: openPosts }) }));

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
});

it.each([
  ["Ctrl+S", "ctrlKey"],
  ["Cmd+S", "metaKey"],
])(
  "recovers a local draft and saves immediately on %s",
  async (_label, modifier) => {
    const post = { ...postFixture, blocks: [...postFixture.blocks] };
    const draft = { ...post, title: "Recovered work" };
    localStorage.setItem(
      recoveryKey(post.id),
      JSON.stringify({ base: post, draft }),
    );
    const send = vi
      .fn()
      .mockResolvedValue(Response.json({ ...draft, revision: 2 }));
    vi.stubGlobal("fetch", send);
    render(<Canvas post={post} />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Recover edits" }),
    );
    const title = screen.getByRole("textbox", { name: "Post title" });
    expect(title).toHaveValue("Recovered work");
    fireEvent.keyDown(title, { key: "s", [modifier]: true });
    expect(send).toHaveBeenCalledWith(
      "/api/me/posts/" + post.id + "/draft",
      expect.objectContaining({
        method: "PATCH",
        headers: expect.objectContaining({ "If-Match": '"revision-1"' }),
      }),
    );
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Saved"),
    );
    expect(localStorage.getItem(recoveryKey(post.id))).toBeNull();
  },
);

it("warns on unload and attempts a save before returning to Posts", async () => {
  const post = { ...postFixture, blocks: [...postFixture.blocks] };
  const send = vi
    .fn()
    .mockResolvedValue(Response.json({ ...post, title: "Edit", revision: 2 }));
  vi.stubGlobal("fetch", send);
  render(<Canvas post={post} />);
  fireEvent.change(screen.getByRole("textbox", { name: "Post title" }), {
    target: { value: "Edit" },
  });
  const event = new Event("beforeunload", { cancelable: true });
  fireEvent(window, event);
  expect(event.defaultPrevented).toBe(true);
  fireEvent.click(screen.getByRole("link", { name: "Posts" }));
  await waitFor(() => expect(openPosts).toHaveBeenCalledWith("/"));
  expect(send).toHaveBeenCalledTimes(1);
});

it("asks for image alt text or decorative before attempting draft sync", async () => {
  const imageId = "11111111-1111-4111-8111-111111111111";
  const post = {
    ...postFixture,
    blocks: [{ id: "img-1", type: "image" as const, assetId: imageId }],
  };
  const send = vi.fn().mockResolvedValue(
    Response.json({
      ...post,
      blocks: [
        { id: "img-1", type: "image", assetId: imageId, decorative: true },
      ],
      revision: 2,
    }),
  );
  vi.stubGlobal("fetch", send);
  render(<Canvas post={post} />);

  fireEvent.click(screen.getByRole("button", { name: "Edit alt text" }));
  fireEvent.change(
    screen.getByPlaceholderText("Describe this image for readers"),
    {
      target: { value: "" },
    },
  );
  fireEvent.click(screen.getByRole("button", { name: "Edit alt text" }));

  // Trigger a draft edit (title change) while the image still lacks alt text.
  fireEvent.change(screen.getByRole("textbox", { name: "Post title" }), {
    target: { value: "With image" },
  });

  await waitFor(() =>
    expect(screen.getByRole("status")).toHaveTextContent(
      "Needs image alt text",
    ),
  );
  expect(send).not.toHaveBeenCalled();

  // Marking the image as decorative clears the block and syncs immediately on save.
  fireEvent.click(screen.getByRole("button", { name: "Edit alt text" }));
  fireEvent.click(screen.getByLabelText("Mark as decorative"));
  fireEvent.keyDown(screen.getByRole("textbox", { name: "Post title" }), {
    key: "s",
    ctrlKey: true,
  });

  await waitFor(() =>
    expect(screen.getByRole("status")).toHaveTextContent("Saved"),
  );
  expect(send).toHaveBeenCalledTimes(1);
});
