import type { Block } from "@/features/canvas/blocks/block-registry";

export function extractOutlineHeadings(blocks: Block[]): Block[] {
  return blocks.filter(
    (block) =>
      (block.type === "heading" || block.type === "subheading") &&
      (block.text ?? "").trim().length > 0,
  );
}
