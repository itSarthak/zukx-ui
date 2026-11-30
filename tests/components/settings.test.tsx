// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { SettingsDialog } from "@/features/settings/SettingsDialog";
import { WallPreview } from "@/features/posts/WallPreview";

it("keeps a rejected image separate from the account visibility control", async () => {
  const send = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 422 }))
    .mockResolvedValueOnce(Response.json({ visibility: "private" }));
  vi.stubGlobal("fetch", send);
  try {
    render(
      <SettingsDialog
        profile={{
          handle: "fieldnotes",
          firstName: "Alex",
          bio: "Notes",
          visibility: "public",
        }}
        onClose={() => {}}
      />,
    );
    expect(
      screen.getByRole("heading", { name: "Profile" }),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Profile image"), {
      target: {
        files: [new File(["bad"], "example.png", { type: "image/png" })],
      },
    });
    expect(await screen.findByRole("alert")).toHaveTextContent(/image/i);
    const privacy = screen.getByRole("switch", { name: "Private account" });
    expect(privacy).toHaveAttribute("aria-checked", "false");
    fireEvent.click(privacy);
    expect(
      await screen.findByText("Private", { exact: true }),
    ).toBeInTheDocument();
    expect(privacy).toHaveAttribute("aria-checked", "true");
  } finally {
    vi.unstubAllGlobals();
  }
});

it("uses owner media and opens the live version from an owner wall preview", async () => {
  const image = "ba5e2e70-5419-4c29-a684-d4beced33aa4";
  const ownerPostId = "0c533aff-8d36-4f0f-bd33-cb1db01a3cd9";
  const send = vi.fn().mockResolvedValue(
    Response.json({
      profile: { name: "Alex", handle: "fieldnotes", wallCoverAssetId: image },
      featured: [],
      posts: [{ title: "Published post", slug: "published-post", ownerPostId }],
    }),
  );
  vi.stubGlobal("fetch", send);
  try {
    const { container } = render(
      <WallPreview theme="light" onClose={() => {}} />,
    );
    expect(
      await screen.findByRole("link", { name: "Published post" }),
    ).toHaveAttribute("href", "/posts/" + ownerPostId + "?preview=live");
    expect(container.querySelector("img")).toHaveAttribute(
      "src",
      "/api/me/assets/" + image + "/content",
    );
    expect(send).toHaveBeenCalledWith(
      "/api/me/wall-preview",
      expect.objectContaining({ cache: "no-store" }),
    );
  } finally {
    vi.unstubAllGlobals();
  }
});
