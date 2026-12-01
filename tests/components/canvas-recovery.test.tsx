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
  await waitFor(() => expect(openPosts).toHaveBeenCalledWith("/posts"));
  expect(send).toHaveBeenCalledTimes(1);
});
