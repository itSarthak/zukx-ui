// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { PublishingDialog } from "@/features/publishing/PublishingDialog";
import { ReaderPreview } from "@/features/publishing/ReaderPreview";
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
