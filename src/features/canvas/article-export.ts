import { imagePath } from "@/features/reader/reader-links";
import { slugFromTitle } from "@/features/publishing/publication-client";
import { projectDraft } from "@/shared/reader/project-draft";
import type { Block } from "./blocks/block-registry";
import type { Draft } from "./canvas-store";
import { sanitizedRichText } from "./clipboard";

function escapeMarkdown(text: string) {
  return text
    .replace(/[\\`*_\[\]<>~]/g, "\\$&")
    .replace(/^(\s*)([#>+-]|\d+\.) /gm, "$1\\$2 ");
}

function fence(text: string) {
  const length = (text.match(/`+/g) ?? []).reduce(
    (longest, run) => Math.max(longest, run.length),
    0,
  );
  return "`".repeat(length + 1);
}

function codeBlock(text: string, language = "") {
  const ticks = "``" + fence(text);
  return ticks + language + "\n" + text + "\n" + ticks;
}

function linkDestination(url: string) {
  return "<" + url.replace(/[<>\s]/g, encodeURIComponent) + ">";
}

function inlineMarkdown(block: Block) {
  if (!block.richText) return escapeMarkdown(block.text ?? "");
  const content = document.createElement("template");
  content.innerHTML = sanitizedRichText(block.richText);

  function render(node: Node): string {
    if (!(node instanceof Element))
      return escapeMarkdown(node.textContent ?? "");
    const children = Array.from(node.childNodes, render).join("");
    switch (node.tagName) {
      case "STRONG":
        return "**" + children + "**";
      case "EM":
        return "*" + children + "*";
      case "S":
        return "~~" + children + "~~";
      case "A":
        return (
          "[" +
          children +
          "](" +
          linkDestination(node.getAttribute("href") ?? "") +
          ")"
        );
      case "CODE": {
        const text = node.textContent ?? "";
        const ticks = fence(text);
        return ticks + " " + text + " " + ticks;
      }
      case "BR":
        return "\n";
      default:
        return children;
    }
  }
  return Array.from(content.content.childNodes, render).join("");
}

function exportBlock(block: Block, markdown: boolean, origin: string) {
  const { text = "", rows = [], alt = "", assetId, url } = block;
  const content =
    markdown && block.type !== "code" ? inlineMarkdown(block) : text;
  switch (block.type) {
    case "heading":
      return (markdown ? "## " : "") + content;
    case "subheading":
      return (markdown ? "### " : "") + content;
    case "bulleted-list":
      return "- " + content;
    case "numbered-list":
      return "1. " + content;
    case "block-quote":
    case "pull-quote":
      return markdown
        ? content
            .split("\n")
            .map((line) => "> " + line)
            .join("\n")
        : content;
    case "code":
      return markdown ? codeBlock(text) : text;
    case "table": {
      if (!markdown) return rows.map((row) => row.join("\t")).join("\n");
      if (!rows.length) return "";
      const columns = Math.max(...rows.map((row) => row.length));
      const row = (cells: string[]) =>
        "| " +
        Array.from({ length: columns }, (_, index) =>
          escapeMarkdown(cells[index] ?? "")
            .replace(/\|/g, "\\|")
            .replace(/\r?\n/g, "<br>"),
        ).join(" | ") +
        " |";
      return [
        row(rows[0]),
        row(Array<string>(columns).fill("---")),
        ...rows.slice(1).map(row),
      ].join("\n");
    }
    case "divider":
      return "---";
    case "image":
      return markdown && assetId
        ? "![" +
            escapeMarkdown(alt) +
            "](" +
            linkDestination(origin + imagePath(assetId, true)) +
            ")"
        : alt;
    case "url-embed":
      return url ?? "";
    case "html-embed":
      return block.html && markdown
        ? codeBlock(block.html, "html")
        : (block.html ?? "");
    default:
      return content;
  }
}

export function articleText(draft: Draft, markdown: boolean, origin: string) {
  const article = projectDraft(draft);
  const title = article.title || "Untitled post";
  let output = markdown ? "# " + escapeMarkdown(title) : title;
  let previous: Block["type"] | undefined;
  for (const block of article.blocks) {
    const content = exportBlock(block, markdown, origin);
    if (!content) continue;
    const adjacentList =
      previous === block.type &&
      (block.type === "numbered-list" || block.type === "bulleted-list");
    output += (adjacentList ? "\n" : "\n\n") + content;
    previous = block.type;
  }
  return output + "\n";
}

export function downloadArticle(draft: Draft, format: "markdown" | "txt") {
  const markdown = format === "markdown";
  const blob = new Blob(
    [articleText(draft, markdown, window.location.origin)],
    {
      type: (markdown ? "text/markdown" : "text/plain") + ";charset=utf-8",
    },
  );
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = slugFromTitle(draft.title) + (markdown ? ".md" : ".txt");
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
