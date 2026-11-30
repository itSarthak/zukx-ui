import { expect, it } from "vitest";
import { projectDraft, readerHasChanges } from "@/shared/reader/project-draft";
import { postFixture } from "../fixtures/author-publishing";

it("excludes author-only fields and empty text from previews and pending reader changes", () => {
  const draft = {
    ...postFixture,
    blocks: [
      { id: "heading", type: "heading" as const, text: "Public heading" },
      { id: "empty", type: "text" as const, text: "  " },
      { id: "note", type: "private-note" as const, text: "private details" },
      { id: "later", type: "tk-reminder" as const, text: "do later" },
    ],
  };
  const live = projectDraft(draft);
  expect(live.blocks.map(({ id }) => id)).toEqual(["heading"]);
  expect(
    readerHasChanges(
      {
        ...draft,
        blocks: draft.blocks.map((block) =>
          block.id === "note" ? { ...block, text: "another note" } : block,
        ),
      },
      live,
    ),
  ).toBe(false);
  expect(readerHasChanges({ ...draft, title: "Changed" }, live)).toBe(true);
});
