import { safeHttpUrl } from "@/shared/ui/SafeEmbed";
import { newBlock, type Block, type BlockType } from "./blocks/block-registry";

const richTags: Record<string, string> = {
  B: "strong",
  STRONG: "strong",
  I: "em",
  EM: "em",
  U: "u",
  CODE: "code",
  S: "s",
};

export function escapeText(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function richText(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE)
    return escapeText(node.textContent ?? "");
  if (!(node instanceof Element)) return "";
  if (node.matches("script,style,iframe,object,embed,template")) return "";
  if (node.tagName === "BR") return "<br>";
  const children = Array.from(node.childNodes, richText).join("");
  if (node.tagName === "A") {
    const href = safeHttpUrl(node.getAttribute("href") ?? "");
    return href
      ? '<a href="' + escapeText(href) + '">' + children + "</a>"
      : children;
  }
  if (node.tagName === "SMALL") return "<small>" + children + "</small>";
  if (node.tagName === "SPAN" && node.getAttribute("data-size") === "large") {
    return '<span data-size="large">' + children + "</span>";
  }
  const tag = Object.hasOwn(richTags, node.tagName)
    ? richTags[node.tagName]
    : null;
  return tag ? "<" + tag + ">" + children + "</" + tag + ">" : children;
}

export function sanitizedRichText(value: string) {
  const fragment = document.createElement("template");
  fragment.innerHTML = value;
  return Array.from(fragment.content.childNodes, richText).join("");
}

function textBlock(type: BlockType, text: string, rich?: string): Block {
  return {
    ...newBlock(type),
    text,
    ...(rich && rich !== escapeText(text) ? { richText: rich } : {}),
  };
}

function fromHtml(html: string) {
  const tree = document.createElement("template");
  tree.innerHTML = html;
  const blocks: Block[] = [];
  let omitted = false;

  function visit(node: Node, list: BlockType = "bulleted-list") {
    if (node.nodeType === Node.TEXT_NODE) {
      const value = node.textContent ?? "";
      if (value.trim()) blocks.push(textBlock("text", value));
      return;
    }
    if (!(node instanceof Element)) return;
    if (node.matches("script,style,iframe,object,embed,template,video,audio")) {
      omitted = true;
      return;
    }
    if (node.matches("ul,ol")) {
      const type = node.tagName === "OL" ? "numbered-list" : "bulleted-list";
      node.childNodes.forEach((child) => visit(child, type));
      return;
    }
    if (node.tagName === "TABLE") {
      const rows = Array.from(node.querySelectorAll("tr"), (row) =>
        Array.from(row.children, (cell) => cell.textContent ?? ""),
      ).filter((row) => row.length);
      const width = Math.max(...rows.map((row) => row.length));
      if (rows.length && Number.isFinite(width)) {
        blocks.push({
          ...newBlock("table"),
          rows: rows.map((row) =>
            Array.from({ length: width }, (_, i) => row[i] ?? ""),
          ),
        });
      }
      return;
    }
    if (node.tagName === "IMG") {
      const alt = node.getAttribute("alt")?.trim();
      if (alt) blocks.push(textBlock("text", alt));
      omitted = true;
      return;
    }
    if (node.tagName === "HR") {
      blocks.push(newBlock("divider"));
      return;
    }
    if (
      node.matches("html,body,main,article,section") ||
      (node.matches("div,blockquote") &&
        node.querySelector("h1,h2,h3,h4,p,div,ul,ol,table,pre,img"))
    ) {
      if (node.tagName !== "BLOCKQUOTE") {
        node.childNodes.forEach((child) => visit(child, list));
        return;
      }
    }
    const content = node.cloneNode(true) as Element;
    content
      .querySelectorAll(
        "script,style,iframe,object,embed,template,video,audio,img",
      )
      .forEach((child) => {
        omitted = true;
        if (child.tagName === "IMG" && child.getAttribute("alt")) {
          child.replaceWith(
            document.createTextNode(child.getAttribute("alt") ?? ""),
          );
        } else {
          child.remove();
        }
      });
    const type = node.matches("h1,h2")
      ? "heading"
      : node.matches("h3,h4,h5,h6")
        ? "subheading"
        : node.tagName === "BLOCKQUOTE"
          ? "block-quote"
          : node.tagName === "PRE"
            ? "code"
            : node.tagName === "LI"
              ? list
              : "text";
    content
      .querySelectorAll("br")
      .forEach((br) => br.replaceWith(document.createTextNode("\n")));
    const text = content.textContent ?? "";
    if (text.trim())
      blocks.push(
        textBlock(
          type,
          text,
          Array.from(content.childNodes, richText).join(""),
        ),
      );
  }
  tree.content.childNodes.forEach((node) => visit(node));
  return { blocks, omitted };
}

function markdownInline(value: string) {
  const tokens = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^\s)]+\))/g;
  let text = "";
  let rich = "";
  let index = 0;
  for (const part of value.matchAll(tokens)) {
    const preceding = value.slice(index, part.index);
    text += preceding;
    rich += escapeText(preceding);
    const raw = part[0];
    const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(raw);
    if (link) {
      const url = safeHttpUrl(link[2]);
      text += link[1];
      rich += url
        ? '<a href="' + escapeText(url) + '">' + escapeText(link[1]) + "</a>"
        : escapeText(link[1]);
    } else {
      const width = raw.startsWith("**") ? 2 : 1;
      const tag = width === 2 ? "strong" : raw.startsWith("*") ? "em" : "code";
      const content = raw.slice(width, -width);
      text += content;
      rich += "<" + tag + ">" + escapeText(content) + "</" + tag + ">";
    }
    index = part.index + raw.length;
  }
  return [
    text + value.slice(index),
    rich + escapeText(value.slice(index)),
  ] as const;
}

function markdownLines(plain: string): Block[] {
  const singleUrl =
    /^https?:\/\/\S+$/i.test(plain.trim()) && safeHttpUrl(plain.trim());
  if (singleUrl) return [{ ...newBlock("url-embed"), url: singleUrl }];
  const blocks: Block[] = [];
  const lines = plain.replace(/\r\n?/g, "\n").split("\n");
  let paragraph: string[] = [];

  function flush() {
    if (!paragraph.length) return;
    blocks.push(textBlock("text", ...markdownInline(paragraph.join("\n"))));
    paragraph = [];
  }

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    if (/^```/.test(line)) {
      flush();
      const code: string[] = [];
      while (index + 1 < lines.length && !/^```/.test(lines[index + 1]))
        code.push(lines[++index]);
      if (index + 1 < lines.length) index++;
      blocks.push(textBlock("code", code.join("\n")));
      continue;
    }
    if (
      line.includes("|") &&
      /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(
        lines[index + 1] ?? "",
      )
    ) {
      flush();
      const cells = (row: string) =>
        row
          .trim()
          .replace(/^\||\|$/g, "")
          .split("|")
          .map((value) => value.trim());
      const rows = [cells(line)];
      index++;
      while (lines[index + 1]?.includes("|")) {
        const row = cells(lines[++index]);
        rows.push(rows[0].map((_, column) => row[column] ?? ""));
      }
      blocks.push({ ...newBlock("table"), rows });
      continue;
    }
    const marker = /^(#{1,6}|>|[-+*]|\d+[.)])\s+(.+)$/.exec(line);
    if (marker) {
      flush();
      const prefix = marker[1];
      const type = prefix.startsWith("#")
        ? prefix.length > 2
          ? "subheading"
          : "heading"
        : prefix === ">"
          ? "block-quote"
          : /^\d/.test(prefix)
            ? "numbered-list"
            : "bulleted-list";
      blocks.push(textBlock(type, ...markdownInline(marker[2])));
    } else if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      flush();
      blocks.push(newBlock("divider"));
    } else if (line.trim()) {
      paragraph.push(line);
    } else {
      flush();
    }
  }
  flush();
  return blocks;
}

function mergeColonTextBlocks(blocks: Block[]): Block[] {
  if (
    blocks.length > 1 &&
    blocks.every((block) => block.type === "text") &&
    blocks.some((block) => (block.text ?? "").includes(":"))
  ) {
    const text = blocks.map((block) => block.text ?? "").join("\n");
    const hasRich = blocks.some((block) => Boolean(block.richText));
    const rich = hasRich
      ? blocks
          .map((block) => block.richText ?? escapeText(block.text ?? ""))
          .join("<br>")
      : undefined;
    return [textBlock("text", text, rich)];
  }
  return blocks;
}

export function clipboardBlocks(html: string, plain: string) {
  if (html) {
    const result = fromHtml(html);
    if (result.blocks.length || !plain.trim()) {
      return {
        blocks: mergeColonTextBlocks(result.blocks),
        omitted: result.omitted,
      };
    }
    return {
      blocks: mergeColonTextBlocks(markdownLines(plain)),
      omitted: result.omitted,
    };
  }
  return {
    blocks: mergeColonTextBlocks(markdownLines(plain)),
    omitted: false,
  };
}

export function pastePosition(
  currentText: string,
  offset: number,
  blocks: readonly Block[],
): "inline" | "after" | "replace" {
  if (blocks.length === 1 && blocks[0].type === "text") return "inline";
  if (!currentText.trim() && offset === 0) return "replace";
  return "after";
}
