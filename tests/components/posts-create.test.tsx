// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { PostsDashboard } from "@/features/posts/PostsDashboard";
import { postFixture } from "../fixtures/author-publishing";

afterEach(() => vi.unstubAllGlobals());

it("opens the ID confirmed by the blank-draft creation endpoint", async () => {
  const send = vi.fn((input: RequestInfo | URL) => {
    if (String(input).includes("/api/me/notifications")) {
      return Promise.resolve(Response.json({ unread: 0 }));
    }
    return Promise.resolve(Response.json(postFixture));
  });
  vi.stubGlobal("fetch", send);
  const open = vi.fn();
  render(<PostsDashboard posts={[]} handle="fixture" onOpen={open} />);
  fireEvent.click(screen.getByRole("button", { name: "Create blog" }));
  await waitFor(() =>
    expect(open).toHaveBeenCalledWith("/posts/" + postFixture.id),
  );
  expect(send).toHaveBeenCalledWith(
    "/api/me/posts",
    expect.objectContaining({ method: "POST" }),
  );
});
