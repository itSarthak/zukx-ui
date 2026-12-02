// @vitest-environment jsdom
import { expect, it } from "vitest";
import { clipboardBlocks, pastePosition } from "@/features/canvas/clipboard";

it("keeps rich blocks in source order and ignores unsupported active content", () => {
  const result = clipboardBlocks(
    "<h2>Title</h2><p>Plain <strong>bold</strong></p><script>secret()</script><ul><li>One</li><li>Two</li></ul>",
    "",
  );
  expect(result.blocks.map(({ type }) => type)).toEqual([
    "heading",
    "text",
    "bulleted-list",
    "bulleted-list",
  ]);
  expect(result.blocks[1].richText).toBe("Plain <strong>bold</strong>");
  expect(result.omitted).toBe(true);
});

it("parses Markdown and standalone links and inserts multi-block paste below intact text", () => {
  expect(clipboardBlocks("", "https://example.test/path").blocks[0].type).toBe(
    "url-embed",
  );
  const result = clipboardBlocks("", "# Heading\n\n> Quote\n\n1. First");
  expect(result.blocks.map(({ type }) => type)).toEqual([
    "heading",
    "block-quote",
    "numbered-list",
  ]);
  expect(pastePosition("existing text", 5, result.blocks)).toBe("after");
});

it("does not split text blocks on paste when colons appear in the text", () => {
  const plainResult = clipboardBlocks(
    "",
    "Key insight:\n\nHand-coding vs AI agents: a quick note.",
  );
  expect(plainResult.blocks).toHaveLength(1);
  expect(plainResult.blocks[0].type).toBe("text");
  expect(pastePosition("existing ", 9, plainResult.blocks)).toBe("inline");

  const htmlResult = clipboardBlocks(
    "<div>Note:</div><div>Details follow here.</div>",
    "",
  );
  expect(htmlResult.blocks).toHaveLength(1);
  expect(htmlResult.blocks[0].type).toBe("text");
});
