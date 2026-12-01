// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { Canvas } from "@/features/canvas/Canvas";
import type { DraftSaver } from "@/features/canvas/persistence/draft-save";
import { PublicationControls } from "@/features/publishing/PublicationControls";
import { ShareArticle } from "@/features/reader/ShareArticle";
import { TOAST_DURATION_MS } from "@/shared/ui/AppToaster";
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
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("renders rich-colored top-right Sonner toasts with a close button, right-edge animation CSS, and 3.2s auto-dismiss", () => {
  vi.useFakeTimers();
  expect(TOAST_DURATION_MS).toBe(3200);

  const globals = readFileSync(
    resolve(process.cwd(), "src/app/globals.css"),
    "utf8",
  );
  expect(globals).toContain('[data-y-position="top"][data-x-position="right"]');
  expect(globals).toContain("translateX(calc(100% + 24px))");

  act(() => {
    toast.success("Saved draft");
    toast.error("Save failed");
    toast.warning("Account is private");
    toast.info("Select text first");
    vi.advanceTimersByTime(0);
  });

  const toaster = document.querySelector("[data-sonner-toaster]");
  expect(toaster).toBeInTheDocument();

  for (const [type, text] of [
    ["success", "Saved draft"],
    ["error", "Save failed"],
    ["warning", "Account is private"],
    ["info", "Select text first"],
  ] as const) {
    const item = screen.getByText(text).closest("[data-sonner-toast]")!;
    expect(item).toHaveAttribute("data-type", type);
    expect(item).toHaveAttribute("data-rich-colors", "true");
    expect(item).toHaveAttribute("data-y-position", "top");
    expect(item).toHaveAttribute("data-x-position", "right");
    expect(
      within(item as HTMLElement).getByRole("button", { name: "Close toast" }),
    ).toBeInTheDocument();
  }

  // Close button dismisses immediately
  const infoToast = screen
    .getByText("Select text first")
    .closest("[data-sonner-toast]")! as HTMLElement;
  act(() => {
    fireEvent.click(
      within(infoToast).getByRole("button", { name: "Close toast" }),
    );
    vi.advanceTimersByTime(20);
  });
  expect(infoToast).toHaveAttribute("data-removed", "true");

  // Remaining toasts stay visible before 3200ms and auto-dismiss at 3200ms
  act(() => {
    vi.advanceTimersByTime(3100);
  });
  expect(
    screen.getByText("Saved draft").closest("[data-sonner-toast]"),
  ).toHaveAttribute("data-removed", "false");

  act(() => {
    vi.advanceTimersByTime(150);
  });
  expect(
    screen.getByText("Saved draft").closest("[data-sonner-toast]"),
  ).toHaveAttribute("data-removed", "true");
});

it("shows rich Sonner notifications for PublicationControls publish, private warning, copy fallback, and errors", async () => {
  const writeText = vi
    .fn()
    .mockResolvedValueOnce(undefined)
    .mockRejectedValueOnce(new Error("denied"));
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  });

  const snapshotPayload = (revision: number, privateAccount: boolean) => ({
    revision,
    slug: "post-title",
    publicUrl: "https://zukx.test/@writer/post-title",
    privateAccount,
    pendingReaderChanges: false,
    title: "Post title",
    description: "Short summary",
    blocks: [
      { id: postFixture.blocks[0].id, type: "text", text: "Reader content" },
    ],
    coverAssetId: null,
    canonicalUrlOverride: null,
    readerThemeCode: 2,
    wide: false,
    contentFormatVersion: 1,
    tags: [],
  });

  const fetchMock = vi
    .fn()
    // suggestSlug
    .mockResolvedValueOnce(Response.json({ slug: "post-title" }))
    // writePublication (public)
    .mockResolvedValueOnce(Response.json(snapshotPayload(2, false)))
    // readPublication (on rerender as published)
    .mockResolvedValueOnce(Response.json(snapshotPayload(2, false)))
    // readPublication error for Published snapshot
    .mockResolvedValueOnce(new Response(null, { status: 500 }))
    // writePublication (private account)
    .mockResolvedValueOnce(Response.json(snapshotPayload(3, true)));
  vi.stubGlobal("fetch", fetchMock);

  const saver = {
    dirty: false,
    state: { revision: 1 },
    flush: vi.fn().mockResolvedValue(true),
    acknowledgePublication: vi.fn(),
  } as unknown as DraftSaver;

  const draft = {
    ...postFixture,
    title: "Post title",
    description: "Short summary",
    blocks: [{ ...postFixture.blocks[0], text: "Reader content" }],
  };

  const { rerender } = render(
    <PublicationControls
      id={postFixture.id}
      revision={1}
      status="draft"
      draft={draft}
      theme="light"
      readOnly={false}
      saver={saver}
      updateDraft={() => {}}
    />,
  );

  fireEvent.click(screen.getByRole("button", { name: "Publish" }));
  const dialog = await screen.findByRole("dialog");
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Review publication" }),
  );
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Confirm publish" }),
  );

  const publishedToast = (await screen.findByText("Post published")).closest(
    "[data-sonner-toast]",
  )! as HTMLElement;
  expect(publishedToast).toHaveAttribute("data-type", "success");
  expect(
    within(publishedToast).getByRole("button", { name: "Close toast" }),
  ).toBeInTheDocument();

  fireEvent.click(
    within(publishedToast).getByRole("button", { name: "Copy link" }),
  );
  expect(await screen.findByText("Link copied")).toBeInTheDocument();

  rerender(
    <PublicationControls
      id={postFixture.id}
      revision={2}
      status="published"
      draft={draft}
      theme="light"
      readOnly={false}
      saver={{ ...saver, state: { revision: 2 } } as unknown as DraftSaver}
      updateDraft={() => {}}
    />,
  );

  fireEvent.click(screen.getByRole("button", { name: "Published snapshot" }));
  const errorToast = (
    await screen.findByText(
      "The published version could not be loaded. Try again.",
    )
  ).closest("[data-sonner-toast]")!;
  expect(errorToast).toHaveAttribute("data-type", "error");

  fireEvent.click(screen.getByRole("button", { name: "Promote draft" }));
  const promoteDialog = await screen.findByRole("dialog");
  fireEvent.click(
    within(promoteDialog).getByRole("button", { name: "Review publication" }),
  );
  fireEvent.click(
    within(promoteDialog).getByRole("button", { name: "Confirm promotion" }),
  );

  const privateToast = (
    await screen.findByText("Published. Your account is private.")
  ).closest("[data-sonner-toast]")! as HTMLElement;
  expect(privateToast).toHaveAttribute("data-type", "warning");

  fireEvent.click(
    within(privateToast).getByRole("button", { name: "Copy link" }),
  );
  expect(
    await screen.findByDisplayValue("https://zukx.test/@writer/post-title"),
  ).toHaveAttribute("readonly");
});

it("triggers Sonner info and success toasts in Canvas and ShareArticle", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  });

  const post = { ...postFixture, blocks: [...postFixture.blocks] };
  const send = vi
    .fn()
    .mockResolvedValue(
      Response.json({ ...post, revision: 2, status: "archived" }),
    );
  vi.stubGlobal("fetch", send);

  render(
    <>
      <Canvas post={post} authorHandle="writer" />
      <ShareArticle path="/@writer/post-title" />
    </>,
  );

  fireEvent.focus(screen.getByRole("textbox", { name: "Text" }));
  const formatMenu = screen.getByRole("button", { name: "Format" });
  fireEvent.click(formatMenu);
  fireEvent.click(
    within(formatMenu.nextElementSibling as HTMLElement).getByRole("button", {
      name: "Bold",
    }),
  );
  const infoToast = (
    await screen.findByText("Select text in a block before formatting.")
  ).closest("[data-sonner-toast]")!;
  expect(infoToast).toHaveAttribute("data-type", "info");

  fireEvent.click(screen.getByRole("button", { name: "File" }));
  fireEvent.click(screen.getByRole("button", { name: "Archive" }));
  fireEvent.click(
    within(
      screen.getByRole("dialog", { name: "Archive this post?" }),
    ).getByRole("button", { name: "Archive" }),
  );
  await waitFor(() =>
    expect(
      screen.getByText("Post archived.").closest("[data-sonner-toast]"),
    ).toHaveAttribute("data-type", "success"),
  );

  fireEvent.click(screen.getByRole("button", { name: "Copy link" }));
  expect(
    (await screen.findByText("Link copied")).closest("[data-sonner-toast]"),
  ).toHaveAttribute("data-type", "success");
});
