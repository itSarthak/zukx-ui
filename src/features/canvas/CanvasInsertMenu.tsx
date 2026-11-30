import {
  Heading,
  Image,
  Layers,
  ListTree,
  Quote,
  StickyNote,
  Type,
  type LucideIcon,
} from "lucide-react";
import { blockIcons } from "./blocks/block-choices";
import { blockLabel, type BlockType } from "./blocks/block-registry";
import { CanvasMenuItems } from "./CanvasMenuItems";

const groups = [
  {
    label: "Text & code",
    icon: Type,
    blocks: ["text", "code"],
  },
  {
    label: "Heading",
    icon: Heading,
    blocks: ["heading", "subheading", "subtitle", "kicker"],
  },
  {
    label: "Lists",
    icon: ListTree,
    blocks: ["bulleted-list", "numbered-list"],
  },
  {
    label: "Quotes",
    icon: Quote,
    blocks: ["block-quote", "pull-quote"],
  },
  {
    label: "Notes",
    icon: StickyNote,
    blocks: ["private-note", "tk-reminder"],
  },
  {
    label: "Layout",
    icon: Layers,
    blocks: ["table", "divider"],
  },
  {
    label: "Media & embeds",
    icon: Image,
    blocks: ["image", "html-embed", "url-embed"],
  },
] as const satisfies readonly {
  label: string;
  icon: LucideIcon;
  blocks: readonly BlockType[];
}[];

export function CanvasInsertMenu({
  disabled,
  select,
}: {
  disabled: boolean;
  select: (kind: BlockType) => void;
}) {
  return (
    <CanvasMenuItems
      items={groups.map(({ label, icon, blocks }) => ({
        label,
        icon,
        items: blocks.map((kind) => ({
          label: blockLabel(kind),
          icon: blockIcons[kind],
          disabled,
          select: () => select(kind),
        })),
      }))}
    />
  );
}
