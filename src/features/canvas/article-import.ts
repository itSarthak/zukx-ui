import { slugFromTitle } from "@/features/publishing/publication-client";
import { safeHttpUrl } from "@/shared/ui/SafeEmbed";
import { newBlock, type Block, type BlockType } from "./blocks/block-registry";
import { escapeText } from "./clipboard";

export type ImportFormat = "markdown" | "txt";

/** Leaves room under the server's 1 MiB draft limit once rich text is added. */
export const maxImportBytes = 512 * 1024;

export const importExtensions: Record<ImportFormat, readonly string[]> = {
  markdown: [".md", ".markdown", ".mdown", ".mkd"],
  txt: [".txt", ".text"],
};

export type ImportedArticle = {
  title?: string;
  blocks: Block[];
  /** True when parts of the file, such as images, had no block to go into. */
  omitted: boolean;
};

export class ImportError extends Error {}

const titleLimit = 180;

function stem(fileName: string) {
  return fileName.replace(/\.[^./\\]+$/, "").trim();
}

function textBlock(type: BlockType, text: string, rich?: string): Block {
  return {
    ...newBlock(type),
    text,
    ...(rich && rich !== escapeText(text) ? { richText: rich } : {}),
  };
}

type Inline = { text: string; rich: string };
type State = { omitted: boolean };
/** Delimiters already known to have no closer, so long lines stay linear. */
type Scan = Set<string>;

function codeRun(source: string, at: number, unclosed: Scan) {
  let length = 0;
  while (source[at + length] === "`") length++;
  const run = "`".repeat(length);
  if (unclosed.has(run)) return { run, end: -1 };
  let end = source.indexOf(run, at + length);
  while (end >= 0 && source[end + length] === "`")
    end = source.indexOf(run, end + length + 1);
  if (end < 0) unclosed.add(run);
  return { run, end };
}

/** Finds the delimiter that closes an emphasis opened just before `from`. */
function closing(source: string, from: number, mark: string, unclosed: Scan) {
  if (unclosed.has(mark)) return -1;
  for (let index = from; index < source.length; index++) {
    const char = source[index];
    if (char === "\\") {
      index++;
      continue;
    }
    if (char === "`") {
      const { run, end } = codeRun(source, index, unclosed);
      index = end >= 0 ? end + run.length - 1 : index + run.length - 1;
      continue;
    }
    if (!source.startsWith(mark, index) || /\s/.test(source[index - 1]))
      continue;
    if (mark.length === 1 && source[index + 1] === mark) {
      // A double delimiter inside single emphasis belongs to nested strong text.
      index++;
      continue;
    }
    let end = index;
    while (mark.length === 2 && source[end + 2] === mark[0]) end++;
    if (
      mark[0] === "_" &&
      /[\p{L}\p{N}]/u.test(source[end + mark.length] ?? "")
    )
      continue;
    if (end > from) return end;
  }
  unclosed.add(mark);
  return -1;
}

// CommonMark caps link labels at 999 characters, which also bounds the search.
const imagePattern =
  /!\[(?:\\.|[^\]\\]){0,999}\]\((?:<[^>\n]*>|[^)\s]*)(?:\s+(?:"[^"]*"|'[^']*'))?\)/y;
const linkPattern =
  /\[((?:\\.|[^\]\\]){1,999})\]\((?:<([^>\n]*)>|([^)\s]*))(?:\s+(?:"[^"]*"|'[^']*'))?\)/y;
const autolinkPattern = /<(https?:\/\/[^\s<>]+)>/iy;
const escapedNumberPattern = /\\(\d+\.)/y;
const markPattern = /\*\*|__|~~|\*|_/y;

function match(pattern: RegExp, source: string, index: number) {
  pattern.lastIndex = index;
  return pattern.exec(source);
}

function inline(source: string, state: State): Inline {
  const unclosed: Scan = new Set();
  let text = "";
  let rich = "";
  const add = (value: string, markup = escapeText(value)) => {
    text += value;
    rich += markup;
  };
  let index = 0;
  while (index < source.length) {
    const char = source[index];
    if (char === "\\" && /^[!-/:-@[-`{-~]$/.test(source[index + 1] ?? "")) {
      add(source[index + 1]);
      index += 2;
      continue;
    }
    // The canvas exporter writes "\1." to keep a number from reading as a list.
    const number =
      char === "\\" ? match(escapedNumberPattern, source, index) : null;
    if (number) {
      add(number[1]);
      index += number[0].length;
      continue;
    }
    if (char === "\n") {
      add("\n", "<br>");
      index++;
      continue;
    }
    if (char === "`") {
      const { run, end } = codeRun(source, index, unclosed);
      if (end < 0) {
        add(run);
        index += run.length;
        continue;
      }
      let code = source.slice(index + run.length, end).replace(/\n/g, " ");
      if (/^ .*\S.* $/.test(code)) code = code.slice(1, -1);
      add(code, "<code>" + escapeText(code) + "</code>");
      index = end + run.length;
      continue;
    }
    const image =
      char === "!" && source[index + 1] === "["
        ? match(imagePattern, source, index)
        : null;
    if (image) {
      state.omitted = true;
      index += image[0].length;
      continue;
    }
    const link = char === "[" ? match(linkPattern, source, index) : null;
    if (link) {
      const label = inline(link[1], state);
      const url = safeHttpUrl(link[2] ?? link[3] ?? "");
      text += label.text;
      rich += url
        ? '<a href="' + escapeText(url) + '">' + label.rich + "</a>"
        : label.rich;
      index += link[0].length;
      continue;
    }
    const autolink =
      char === "<" ? match(autolinkPattern, source, index) : null;
    if (autolink) {
      const url = safeHttpUrl(autolink[1]);
      add(
        autolink[1],
        url
          ? '<a href="' +
              escapeText(url) +
              '">' +
              escapeText(autolink[1]) +
              "</a>"
          : undefined,
      );
      index += autolink[0].length;
      continue;
    }
    const mark = match(markPattern, source, index)?.[0];
    const opens =
      mark &&
      !/\s/.test(source[index + mark.length] ?? " ") &&
      !(mark[0] === "_" && /[\p{L}\p{N}]/u.test(source[index - 1] ?? ""));
    const end = opens
      ? closing(source, index + mark.length, mark, unclosed)
      : -1;
    if (mark && end >= 0) {
      const inner = inline(source.slice(index + mark.length, end), state);
      const tag = mark === "~~" ? "s" : mark.length === 2 ? "strong" : "em";
      text += inner.text;
      rich += "<" + tag + ">" + inner.rich + "</" + tag + ">";
      index = end + mark.length;
      continue;
    }
    add(mark ?? char);
    index += mark?.length ?? 1;
  }
  return { text, rich };
}

/** Joins wrapped source lines the way Markdown does: a soft break is a space. */
function joinLines(lines: readonly string[]) {
  return lines
    .map((line, index) => {
      const last = index === lines.length - 1;
      const trimmed = line.trim();
      if (last) return trimmed.replace(/\\$/, "");
      if (/ {2,}$/.test(line)) return trimmed + "\n";
      if (trimmed.endsWith("\\")) return trimmed.slice(0, -1) + "\n";
      return trimmed + " ";
    })
    .join("");
}

function tableCells(row: string) {
  const cells: string[] = [];
  let cell = "";
  const body = row
    .trim()
    .replace(/^\|/, "")
    .replace(/(?<!\\)\|$/, "");
  for (let index = 0; index < body.length; index++) {
    if (body[index] === "\\" && body[index + 1] === "|") {
      cell += "|";
      index++;
    } else if (body[index] === "|") {
      cells.push(cell);
      cell = "";
    } else {
      cell += body[index];
    }
  }
  cells.push(cell);
  return cells.map((value) => value.trim().replace(/<br\s*\/?>/gi, "\n"));
}

const fencePattern = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const headingPattern = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$/;
const rulePattern = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const quotePattern = /^ {0,3}> ?(.*)$/;
const listPattern = /^(\s*)([-+*]|\d{1,9}[.)])(?:[ \t]+(.*))?$/;
const tableRulePattern = /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)*\|?\s*$/;

function markdownArticle(
  source: string,
  takeTitle: boolean,
  fileName: string,
): ImportedArticle {
  const state: State = { omitted: false };
  const blocks: Block[] = [];
  let lines = source.split("\n");
  let title: string | undefined;

  if (/^-{3}\s*$/.test(lines[0] ?? "")) {
    const close = lines.findIndex(
      (line, index) => index > 0 && /^(?:-{3}|\.{3})\s*$/.test(line),
    );
    if (close > 0) {
      const field = lines
        .slice(1, close)
        .map((line) => /^title:\s*(.+?)\s*$/i.exec(line)?.[1])
        .find(Boolean);
      if (field) title = field.replace(/^(["'])(.*)\1$/, "$2");
      lines = lines.slice(close + 1);
    }
  }

  let paragraph: string[] = [];
  function flush() {
    if (!paragraph.length) return;
    const { text, rich } = inline(joinLines(paragraph), state);
    if (text.trim()) blocks.push(textBlock("text", text, rich));
    paragraph = [];
  }
  function heading(level: number, content: string) {
    const { text, rich } = inline(content.trim(), state);
    if (!text.trim()) return;
    if (level === 1 && takeTitle && !title && !blocks.length) {
      title = text.replace(/\s+/g, " ");
      return;
    }
    blocks.push(textBlock(level <= 2 ? "heading" : "subheading", text, rich));
  }

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    if (!line.trim()) {
      flush();
      continue;
    }
    const fence = fencePattern.exec(line);
    if (fence && !(fence[1][0] === "`" && fence[2].includes("`"))) {
      flush();
      const [marker] = fence[1];
      const close = new RegExp(
        "^ {0,3}" +
          (marker === "`" ? "`" : "~") +
          "{" +
          fence[1].length +
          ",}\\s*$",
      );
      const code: string[] = [];
      while (index + 1 < lines.length && !close.test(lines[index + 1]))
        code.push(lines[++index]);
      index++;
      if (code.join("").trim()) blocks.push(textBlock("code", code.join("\n")));
      continue;
    }
    if (paragraph.length && /^ {0,3}(=+|-+)\s*$/.test(line)) {
      const level = line.trim()[0] === "=" ? 1 : 2;
      const content = joinLines(paragraph);
      paragraph = [];
      heading(level, content);
      continue;
    }
    if (rulePattern.test(line)) {
      flush();
      blocks.push(newBlock("divider"));
      continue;
    }
    const atx = headingPattern.exec(line);
    if (atx) {
      flush();
      heading(atx[1].length, atx[2] ?? "");
      continue;
    }
    if (line.includes("|") && tableRulePattern.test(lines[index + 1] ?? "")) {
      flush();
      const header = tableCells(line);
      const rows = [header];
      index++;
      while (lines[index + 1]?.trim() && lines[index + 1].includes("|")) {
        const row = tableCells(lines[++index]);
        rows.push(header.map((_, column) => row[column] ?? ""));
      }
      blocks.push({
        ...newBlock("table"),
        rows: rows.map((row) => row.map((cell) => inline(cell, state).text)),
      });
      continue;
    }
    if (quotePattern.test(line)) {
      flush();
      const quoted: string[] = [];
      while (index < lines.length && quotePattern.test(lines[index]))
        quoted.push(quotePattern.exec(lines[index++])![1]);
      index--;
      const paragraphs = quoted
        .join("\n")
        .split(/\n\s*\n/)
        .map((part) => joinLines(part.split("\n")))
        .filter((part) => part.trim());
      const { text, rich } = inline(paragraphs.join("\n"), state);
      if (text.trim()) blocks.push(textBlock("block-quote", text, rich));
      continue;
    }
    const item = listPattern.exec(line);
    if (item && (!paragraph.length || item[1].length < 4)) {
      flush();
      const content = [item[3] ?? ""];
      while (
        index + 1 < lines.length &&
        lines[index + 1].trim() &&
        /^\s/.test(lines[index + 1]) &&
        !listPattern.test(lines[index + 1])
      )
        content.push(lines[++index]);
      const body = joinLines(content).replace(
        /^\[([ xX])\]\s+/,
        (_, done: string) => (done === " " ? "☐ " : "☑ "),
      );
      const { text, rich } = inline(body, state);
      if (text.trim())
        blocks.push(
          textBlock(
            /^\d/.test(item[2]) ? "numbered-list" : "bulleted-list",
            text,
            rich,
          ),
        );
      continue;
    }
    if (/^\s*<!--.*-->\s*$/.test(line)) continue;
    paragraph.push(line);
  }
  flush();

  if (!title && takeTitle) title = stem(fileName) || undefined;
  return { title: title?.slice(0, titleLimit), blocks, omitted: state.omitted };
}

function textArticle(
  source: string,
  takeTitle: boolean,
  fileName: string,
): ImportedArticle {
  const paragraphs = source
    .split(/\n[ \t]*\n/)
    .map((part) =>
      part
        .split("\n")
        .map((line) => line.trimEnd())
        .join("\n")
        .replace(/^\n+|\n+$/g, ""),
    )
    .filter((part) => part.trim());
  let title: string | undefined;
  if (takeTitle) {
    const name = stem(fileName);
    const first = paragraphs[0];
    // A file downloaded from the canvas starts with its title and is named after it.
    if (
      first &&
      !first.includes("\n") &&
      slugFromTitle(first) === slugFromTitle(name.replace(/\s*\(\d+\)$/, ""))
    ) {
      title = first.trim();
      paragraphs.shift();
    } else {
      title = name || undefined;
    }
  }
  return {
    title: title?.slice(0, titleLimit),
    blocks: paragraphs.map((text) => textBlock("text", text)),
    omitted: false,
  };
}

/**
 * Turns a Markdown or plain-text file into canvas blocks. `takeTitle` lets a
 * leading level-one heading, front matter title or file name become the title.
 */
export function importArticle(
  source: string,
  format: ImportFormat,
  { takeTitle, fileName }: { takeTitle: boolean; fileName: string },
): ImportedArticle {
  if (source.includes("\u0000"))
    throw new ImportError("This file isn’t plain text.");
  const normalized = source.replace(/^﻿/, "").replace(/\r\n?/g, "\n");
  return format === "markdown"
    ? markdownArticle(normalized, takeTitle, fileName)
    : textArticle(normalized, takeTitle, fileName);
}

export function importableFile(file: File, format: ImportFormat) {
  const name = file.name.toLowerCase();
  if (!importExtensions[format].some((extension) => name.endsWith(extension)))
    return format === "markdown"
      ? "Choose a Markdown file (.md)."
      : "Choose a text file (.txt).";
  if (file.size > maxImportBytes)
    return "This file is too large. Import files up to 512 KB.";
  return null;
}

export function readFileText(file: File): Promise<string> {
  if (typeof file.text === "function") return file.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}
