import {
  Braces,
  CodeXml,
  Heading1,
  Heading2,
  Image,
  Link,
  List,
  ListOrdered,
  Lock,
  Minus,
  Quote,
  Subtitles,
  Table2,
  TextQuote,
  TriangleAlert,
  Type,
  type LucideIcon,
} from "lucide-react";
import type { BlockType } from "./block-registry";

export const blockIcons: Record<BlockType, LucideIcon> = {
  text: Type,
  heading: Heading1,
  subheading: Heading2,
  subtitle: Subtitles,
  kicker: Type,
  "bulleted-list": List,
  "numbered-list": ListOrdered,
  "block-quote": Quote,
  "pull-quote": TextQuote,
  code: CodeXml,
  "private-note": Lock,
  "tk-reminder": TriangleAlert,
  table: Table2,
  divider: Minus,
  image: Image,
  "html-embed": Braces,
  "url-embed": Link,
};

export const textStyles = [
  "text",
  "heading",
  "subheading",
  "subtitle",
  "kicker",
  "bulleted-list",
  "numbered-list",
  "block-quote",
  "pull-quote",
  "code",
  "private-note",
  "tk-reminder",
] as const satisfies readonly BlockType[];

export const insertStyles: readonly BlockType[] = [
  "text",
  "heading",
  "subheading",
  "subtitle",
  "kicker",
  "bulleted-list",
  "numbered-list",
  "block-quote",
  "pull-quote",
  "code",
  "table",
  "divider",
  "private-note",
  "tk-reminder",
  "image",
  "html-embed",
  "url-embed",
];

export const blockAliases: Partial<Record<BlockType, string>> = {
  text: "paragraph plain",
  heading: "h2 section",
  subheading: "h3 heading",
  kicker: "eyebrow",
  "bulleted-list": "unordered",
  "numbered-list": "ordered",
  table: "grid rows columns",
  "private-note": "author only",
  "tk-reminder": "todo placeholder",
  image: "upload media photo",
  "html-embed": "iframe markup css",
  "url-embed": "video gist link card",
};

export function isTextStyle(type: BlockType) {
  return textStyles.some((style) => style === type);
}
