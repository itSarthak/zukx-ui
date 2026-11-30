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
  fireEvent.click(screen.getByRole("button", { name: "Review publication" }));
  expect(publish).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Confirm publish" }));
  await waitFor(() =>
    expect(publish).toHaveBeenCalledWith(
      expect.objectContaining({
        slug: "post-title",
        tagLabels: ["Books", "Art", "One", "Two", "Three"],
      }),
    ),
  );
});

it("prints the same reader projection shown in preview", () => {
  const print = vi.spyOn(window, "print").mockImplementation(() => {});
  render(<ReaderPreview article={projectDraft(draft)} onClose={() => {}} />);
  expect(screen.getByText("Reader content")).toBeInTheDocument();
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
