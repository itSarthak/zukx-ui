// @vitest-environment jsdom
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { PublishingDialog } from "@/features/publishing/PublishingDialog";
import {
  PreviewButton,
  ReaderPreview,
} from "@/features/publishing/ReaderPreview";
import { projectDraft } from "@/shared/reader/project-draft";
import { postFixture } from "../fixtures/author-publishing";

const draft = {
  ...postFixture,
  title: "Post title",
  blocks: [
    { ...postFixture.blocks[0], text: "Reader content" },
    { id: "secret", type: "private-note" as const, text: "Private content" },
  ],
};

it("requires an authored description, normalizes tags and confirms publication", async () => {
  const publish = vi.fn().mockResolvedValue(undefined);
  render(
    <PublishingDialog
      draft={draft}
      suggestedSlug="post-title"
      onPublish={publish}
      onClose={() => {}}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Review publication" }));
  expect(screen.getByRole("alert")).toHaveTextContent("description");
  fireEvent.change(screen.getByLabelText("Description"), {
    target: { value: "A short description" },
  });
  fireEvent.change(screen.getByLabelText("Tags"), {
    target: { value: "Books, books, Art, One, Two, Three" },
  });
  const reviewBtn = screen.getByRole("button", { name: "Review publication" });
  expect(reviewBtn).toHaveAttribute("data-zukx-shimmer", "");
  fireEvent.click(reviewBtn);
  expect(publish).not.toHaveBeenCalled();
  const confirmBtn = screen.getByRole("button", { name: "Confirm publish" });
  expect(confirmBtn).toHaveAttribute("data-zukx-shimmer", "");
  fireEvent.click(confirmBtn);
  await waitFor(() =>
    expect(publish).toHaveBeenCalledWith(
      expect.objectContaining({
        slug: "post-title",
        tagLabels: ["Books", "Art", "One", "Two", "Three"],
      }),
    ),
  );
});

it("organizes publishing settings into vertical tabs, supports keyboard navigation, and saves grouped fields", async () => {
  const thumbId = "22222222-2222-4222-8222-222222222222";
  const save = vi.fn().mockResolvedValue(undefined);
  render(
    <PublishingDialog
      draft={{
        ...draft,
        description: "Summary text",
        thumbnailAssetId: thumbId,
      }}
      suggestedSlug="post-title"
      onPublish={vi.fn()}
      onSave={save}
      onClose={() => {}}
    />,
  );

  const tablist = screen.getByRole("tablist", { name: "Publishing sections" });
  expect(tablist).toHaveAttribute("aria-orientation", "vertical");
  const detailsTab = screen.getByRole("tab", { name: "Details" });
  const appearanceTab = screen.getByRole("tab", { name: "Appearance" });
  const addressTab = screen.getByRole("tab", { name: "Address & SEO" });

  expect(detailsTab).toHaveAttribute("aria-selected", "true");
  expect(screen.getByAltText("Post thumbnail preview")).toHaveAttribute(
    "src",
    `/api/me/assets/${thumbId}/content`,
  );

  // Navigate tabs via ArrowDown
  fireEvent.keyDown(detailsTab, { key: "ArrowDown" });
  expect(appearanceTab).toHaveAttribute("aria-selected", "true");
  fireEvent.click(screen.getByRole("radio", { name: /Blue/i }));
  fireEvent.click(screen.getByRole("radio", { name: /Full width/i }));

  fireEvent.keyDown(appearanceTab, { key: "ArrowDown" });
  expect(addressTab).toHaveAttribute("aria-selected", "true");
  fireEvent.change(screen.getByLabelText(/Post address/i), {
    target: { value: "Bad Slug!" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save settings" }));
  expect(screen.getByRole("alert")).toHaveTextContent(/lowercase letters/i);

  fireEvent.change(screen.getByLabelText(/Post address/i), {
    target: { value: "updated-address" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save settings" }));
  await waitFor(() =>
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        slug: "updated-address",
        readerThemeCode: 3,
        wide: true,
        thumbnailAssetId: thumbId,
      }),
    ),
  );

  // If user is on Appearance tab and description is cleared -> clicking Review switches to Details tab
  fireEvent.click(detailsTab);
  fireEvent.change(screen.getByLabelText("Description"), {
    target: { value: "" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Remove thumbnail" }));
  expect(screen.queryByAltText("Post thumbnail preview")).toBeNull();
  fireEvent.click(appearanceTab);
  fireEvent.click(screen.getByRole("button", { name: "Review publication" }));
  expect(detailsTab).toHaveAttribute("aria-selected", "true");
  expect(screen.getByRole("alert")).toHaveTextContent("description");
});

it("prints the same reader projection shown in preview and includes the outline for three headings", () => {
  const print = vi.spyOn(window, "print").mockImplementation(() => {});
  const withHeadings = {
    ...draft,
    blocks: [
      ...draft.blocks,
      { id: "h1", type: "heading" as const, text: "First section" },
      { id: "h2", type: "heading" as const, text: "Second section" },
      { id: "h3", type: "heading" as const, text: "Third section" },
    ],
  };
  render(
    <ReaderPreview article={projectDraft(withHeadings)} onClose={() => {}} />,
  );
  expect(screen.getByText("Reader content")).toBeInTheDocument();
  expect(screen.getByText("In this article")).toBeInTheDocument();
  expect(screen.queryByText("Private content")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Print" }));
  expect(print).toHaveBeenCalledOnce();
  print.mockRestore();
});

it("delays hover preview, allows crossing to the card, repositions and restores focus on Escape", () => {
  vi.useFakeTimers();
  try {
    const open = vi.fn();
    render(
      <PreviewButton
        article={projectDraft(draft)}
        theme="light"
        onOpen={open}
      />,
    );
    const button = screen.getByRole("button", { name: "Preview" });
    const rect = vi
      .spyOn(button, "getBoundingClientRect")
      .mockReturnValue(new DOMRect(0, 90, 80, 30));
    const pointer = (element: HTMLElement, type: string) =>
      fireEvent(
        element,
        Object.assign(new MouseEvent(type, { bubbles: true }), {
          pointerType: "mouse",
        }),
      );
    const tick = (ms: number) =>
      act(() => {
        vi.advanceTimersByTime(ms);
      });
    const preview = () =>
      screen.queryByRole("region", { name: "Reader preview" });
    pointer(button, "pointerover");
    tick(120);
    pointer(button, "pointerout");
    tick(280);
    expect(preview()).toBeNull();
    pointer(button, "pointerover");
    tick(279);
    expect(preview()).toBeNull();
    tick(1);
    const card = preview()!;
    expect(card).toHaveStyle({ top: "120px" });
    expect(button).toHaveAttribute("data-previewing", "true");
    pointer(button, "pointerout");
    tick(100);
    pointer(card, "pointerover");
    tick(100);
    expect(preview()).toBe(card);
    rect.mockReturnValue(new DOMRect(0, 160, 80, 30));
    fireEvent.scroll(window);
    expect(card).toHaveStyle({ top: "190px" });
    within(card).getByRole("button", { name: "Close preview" }).focus();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(button).toHaveFocus();
    expect(card).toHaveAttribute("inert");
    tick(170);
    expect(card).not.toBeInTheDocument();
    fireEvent.click(button);
    expect(open).toHaveBeenCalledOnce();
  } finally {
    vi.useRealTimers();
  }
});

it("returns focus to the publication menu trigger after Print, settings, and the live snapshot", async () => {
  const { PublicationControls } = await import(
    "@/features/publishing/PublicationControls"
  );
  const { DraftSaver } = await import(
    "@/features/canvas/persistence/draft-save"
  );
  const saver = new DraftSaver(draft, { load: vi.fn(), save: vi.fn() });
  const print = vi.spyOn(window, "print").mockImplementation(() => {});
  const fetch = vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(async () =>
      Response.json({ ...projectDraft(draft), slug: "post-title", tags: [] }),
    );
  try {
    render(
      <PublicationControls
        id={draft.id}
        revision={draft.revision}
        draft={draft}
        theme="light"
        status="published"
        readOnly={false}
        saver={saver}
        updateDraft={() => {}}
      />,
    );
    const trigger = screen.getByLabelText("Publication actions");
    const menu = trigger.closest("details")!;
    for (const command of [
      "Print",
      "Publishing settings",
      "Published snapshot",
    ]) {
      menu.open = true;
      const button = screen.getByRole("button", { name: command });
      button.focus();
      fireEvent.click(button);
      const dialog = await screen.findByRole("dialog");
      fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
      expect(menu.open).toBe(false);
      expect(trigger).toHaveFocus();
    }
  } finally {
    print.mockRestore();
    fetch.mockRestore();
  }
});
