export const blockTypes = [
  ["text", "Text"],
  ["heading", "Heading"],
  ["subheading", "Subheading"],
  ["subtitle", "Subtitle"],
  ["kicker", "Kicker"],
  ["block-quote", "Block quote"],
  ["pull-quote", "Pull quote"],
  ["bulleted-list", "Bulleted list"],
  ["numbered-list", "Numbered list"],
  ["code", "Code block"],
  ["private-note", "Private note"],
  ["tk-reminder", "TK reminder"],
  ["table", "Table"],
  ["divider", "Divider"],
  ["image", "Image"],
  ["html-embed", "HTML embed"],
  ["url-embed", "URL embed"],
] as const;

export type BlockType = (typeof blockTypes)[number][0];

export type Block = {
  id: string;
  type: BlockType;
  text?: string;
  richText?: string;
  alignment?: "left" | "center" | "right";
  dropCap?: boolean;
  rows?: string[][];
  assetId?: string;
  alt?: string;
  decorative?: boolean;
  url?: string;
  html?: string;
  height?: number;
  scripts?: boolean;
};

export function newBlock(
  type: BlockType = "text",
  id = crypto.randomUUID(),
): Block {
  if (type === "table")
    return { id, type, rows: Array.from({ length: 3 }, () => ["", "", ""]) };
  if (type === "divider") return { id, type };
  if (type === "image") return { id, type, alt: "", decorative: false };
  if (type === "url-embed") return { id, type, url: "" };
  if (type === "html-embed")
    return { id, type, html: "", scripts: false, height: 250 };
  return { id, type, text: "" };
}

export function blockLabel(type: BlockType) {
  return blockTypes.find(([value]) => value === type)?.[1] ?? "Text";
}

export function authorOnly(block: Block) {
  return block.type === "private-note" || block.type === "tk-reminder";
}

export function wordCount(title: string, blocks: readonly Block[]) {
  const count = (text: string) => text.match(/\S+/g)?.length ?? 0;
  return blocks
    .filter((block) => !authorOnly(block))
    .reduce((total, block) => {
      const text =
        block.type === "table"
          ? (block.rows ?? []).flat().join(" ")
          : (block.text ?? "");
      return total + count(text);
    }, count(title));
}
