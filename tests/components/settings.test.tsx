// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ImageCropDialog } from "@/features/settings/ImageCropDialog";
import { SettingsDialog } from "@/features/settings/SettingsDialog";
import { WallPreview } from "@/features/posts/WallPreview";
import { revealTheme } from "@/shared/workspace-appearance";

it("navigates vertical settings tabs, updates appearance, manages profile banner, and isolates account visibility", async () => {
  const send = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 422 }))
    .mockResolvedValueOnce(Response.json({ visibility: "private" }));
  vi.stubGlobal("fetch", send);
  const onTheme = vi.fn();
  const onPalette = vi.fn();
  const coverId = "11111111-1111-4111-8111-111111111111";
  try {
    render(
      <SettingsDialog
        profile={{
          handle: "fieldnotes",
          firstName: "Alex",
          bio: "Notes",
          visibility: "public",
          wallCoverAssetId: coverId,
        }}
        theme="light"
        palette="mono"
        onTheme={onTheme}
        onPalette={onPalette}
        onClose={() => {}}
      />,
    );

    const tablist = screen.getByRole("tablist", { name: "Settings sections" });
    expect(tablist).toHaveAttribute("aria-orientation", "vertical");

    // Appearance tab is active initially
    const appearanceTab = screen.getByRole("tab", { name: "Appearance" });
    expect(appearanceTab).toHaveAttribute("aria-selected", "true");
    fireEvent.click(screen.getByRole("radio", { name: "Dark" }));
    expect(onTheme).toHaveBeenCalledWith("dark");
    fireEvent.click(screen.getByRole("radio", { name: "Green" }));
    expect(onPalette).toHaveBeenCalledWith("green");

    // ArrowDown moves selection to Profile tab
    fireEvent.keyDown(appearanceTab, { key: "ArrowDown" });
    const profileTab = screen.getByRole("tab", { name: "Profile" });
    expect(profileTab).toHaveAttribute("aria-selected", "true");
    expect(
      screen.getByRole("heading", { name: "Profile" }),
    ).toBeInTheDocument();

    // Hover/focus actions allow viewing, editing, and removing banner/avatar/bio
    fireEvent.click(screen.getByRole("button", { name: "View wall image" }));
    expect(
      screen.getByRole("heading", { name: "Wall image" }),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Close image preview" }),
    );

    fireEvent.click(screen.getByRole("button", { name: "Edit bio" }));
    expect(screen.getByLabelText("Bio")).toHaveValue("Notes");
    fireEvent.click(screen.getByRole("button", { name: "Done" }));

    fireEvent.change(screen.getByLabelText("Profile image"), {
      target: {
        files: [new File(["bad"], "example.png", { type: "image/png" })],
      },
    });
    expect(await screen.findByRole("alert")).toHaveTextContent(/image/i);

    // Switch to Account tab and toggle Private account
    fireEvent.click(screen.getByRole("tab", { name: "Account" }));
    const privacy = screen.getByRole("switch", { name: "Private account" });
    expect(privacy).toHaveAttribute("aria-checked", "false");
    fireEvent.click(privacy);
    expect(
      await screen.findByText("Private", { exact: true }),
    ).toBeInTheDocument();
    expect(privacy).toHaveAttribute("aria-checked", "true");
    expect(screen.getByLabelText("First name")).toHaveValue("Alex");
    expect(screen.getByLabelText("Handle")).toHaveValue("@fieldnotes");
  } finally {
    vi.unstubAllGlobals();
  }
});

it("triggers circular view-transition reveal for theme changes and respects reduced motion", async () => {
  const animate = vi.fn();
  const startViewTransition = vi.fn((update: () => void) => {
    update();
    return { ready: Promise.resolve() };
  });
  Object.defineProperty(document, "startViewTransition", {
    configurable: true,
    value: startViewTransition,
  });
  Object.defineProperty(document.documentElement, "animate", {
    configurable: true,
    value: animate,
  });
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockImplementation(() => ({ matches: false })),
  );

  try {
    const button = document.createElement("button");
    button.getBoundingClientRect = () =>
      ({ x: 10, y: 20, width: 32, height: 32 }) as DOMRect;
    const apply = vi.fn();
    revealTheme(button, apply);
    expect(startViewTransition).toHaveBeenCalledTimes(1);
    expect(apply).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(animate).toHaveBeenCalledTimes(1));
    expect(animate.mock.calls[0][0]).toEqual({
      clipPath: [
        "circle(0px at 26px 36px)",
        expect.stringMatching(/^circle\(.+px at 26px 36px\)$/),
      ],
    });

    vi.stubGlobal(
      "matchMedia",
      vi.fn().mockImplementation((query: string) => ({
        matches: query === "(prefers-reduced-motion: reduce)",
      })),
    );
    revealTheme(button, apply);
    expect(startViewTransition).toHaveBeenCalledTimes(1);
    expect(apply).toHaveBeenCalledTimes(2);
  } finally {
    delete (document as { startViewTransition?: unknown }).startViewTransition;
    vi.unstubAllGlobals();
  }
});

it("renders the interactive image cropper with zoom, reset, and keyboard pan controls", () => {
  const onCancel = vi.fn();
  render(
    <ImageCropDialog
      candidate={{
        field: "profileImageAssetId",
        file: new File(["x"], "portrait.jpg", { type: "image/jpeg" }),
        url: "blob:http://localhost/portrait",
        naturalWidth: 1600,
        naturalHeight: 900,
        targetAspect: 1,
        shape: "circle",
        title: "Crop profile image",
      }}
      onCancel={onCancel}
      onConfirm={vi.fn()}
    />,
  );
  expect(
    screen.getByRole("heading", { name: "Crop profile image" }),
  ).toBeInTheDocument();
  const stage = screen.getByRole("application", {
    name: "Position image crop",
  });
  const img = screen.getByAltText("Crop preview");
  const initialTransform = img.style.transform;
  fireEvent.keyDown(stage, { key: "ArrowRight" });
  expect(img.style.transform).not.toBe(initialTransform);

  const zoom = screen.getByRole("slider", { name: "Zoom" });
  fireEvent.change(zoom, { target: { value: "2" } });
  expect(zoom).toHaveValue("2");

  fireEvent.click(screen.getByRole("button", { name: "Reset" }));
  expect(zoom).toHaveValue("1");

  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(onCancel).toHaveBeenCalledTimes(1);
});

it("keeps Settings open when the native file picker is cancelled", () => {
  const onClose = vi.fn();
  render(
    <SettingsDialog
      profile={{ handle: "sarthak", firstName: "Sarthak" }}
      onClose={onClose}
    />,
  );
  fireEvent.click(screen.getByRole("tab", { name: "Profile" }));
  const fileInput = screen.getByLabelText("Profile image");
  fileInput.dispatchEvent(new Event("cancel", { bubbles: true }));
  expect(onClose).not.toHaveBeenCalled();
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

it("triggers circular view-transition reveal for theme changes and respects reduced motion", async () => {
  const animate = vi.fn();
  const startViewTransition = vi.fn((update: () => void) => {
    update();
    return { ready: Promise.resolve() };
  });
  Object.defineProperty(document, "startViewTransition", {
    configurable: true,
    value: startViewTransition,
  });
  Object.defineProperty(document.documentElement, "animate", {
    configurable: true,
    value: animate,
  });
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockImplementation(() => ({ matches: false })),
  );

  try {
    const button = document.createElement("button");
    button.getBoundingClientRect = () =>
      ({ x: 10, y: 20, width: 32, height: 32 }) as DOMRect;
    const apply = vi.fn();
    revealTheme(button, apply);
    expect(startViewTransition).toHaveBeenCalledTimes(1);
    expect(apply).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(animate).toHaveBeenCalledTimes(1));
    expect(animate.mock.calls[0][0]).toEqual({
      clipPath: [
        "circle(0px at 26px 36px)",
        expect.stringMatching(/^circle\(.+px at 26px 36px\)$/),
      ],
    });

    vi.stubGlobal(
      "matchMedia",
      vi.fn().mockImplementation((query: string) => ({
        matches: query === "(prefers-reduced-motion: reduce)",
      })),
    );
    revealTheme(button, apply);
    expect(startViewTransition).toHaveBeenCalledTimes(1);
    expect(apply).toHaveBeenCalledTimes(2);
  } finally {
    delete (document as { startViewTransition?: unknown }).startViewTransition;
    vi.unstubAllGlobals();
  }
});

it("renders the interactive image cropper with zoom, reset, and keyboard pan controls", () => {
  const onCancel = vi.fn();
  render(
    <ImageCropDialog
      candidate={{
        field: "profileImageAssetId",
        file: new File(["x"], "portrait.jpg", { type: "image/jpeg" }),
        url: "blob:http://localhost/portrait",
        naturalWidth: 1600,
        naturalHeight: 900,
        targetAspect: 1,
        shape: "circle",
        title: "Crop profile image",
      }}
      onCancel={onCancel}
      onConfirm={vi.fn()}
    />,
  );
  expect(
    screen.getByRole("heading", { name: "Crop profile image" }),
  ).toBeInTheDocument();
  const stage = screen.getByRole("application", {
    name: "Position image crop",
  });
  const img = screen.getByAltText("Crop preview");
  const initialTransform = img.style.transform;
  fireEvent.keyDown(stage, { key: "ArrowRight" });
  expect(img.style.transform).not.toBe(initialTransform);

  const zoom = screen.getByRole("slider", { name: "Zoom" });
  fireEvent.change(zoom, { target: { value: "2" } });
  expect(zoom).toHaveValue("2");

  fireEvent.click(screen.getByRole("button", { name: "Reset" }));
  expect(zoom).toHaveValue("1");

  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(onCancel).toHaveBeenCalledTimes(1);
});

it("keeps Settings open when the native file picker is cancelled", () => {
  const onClose = vi.fn();
  render(
    <SettingsDialog
      profile={{ handle: "sarthak", firstName: "Sarthak" }}
      onClose={onClose}
    />,
  );
  fireEvent.click(screen.getByRole("tab", { name: "Profile" }));
  const fileInput = screen.getByLabelText("Profile image");
  fileInput.dispatchEvent(new Event("cancel", { bubbles: true }));
  expect(onClose).not.toHaveBeenCalled();
});
