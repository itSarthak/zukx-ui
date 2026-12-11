import { escapeText, sanitizedRichText } from "./clipboard";

export type Format =
  | "strong"
  | "em"
  | "u"
  | "s"
  | "code"
  | "a"
  | "small"
  | "normal"
  | "large";

function richRoot(text: string, markup?: string) {
  const root = document.createElement("div");
  root.innerHTML = markup ? sanitizedRichText(markup) : escapeText(text);
  for (const br of root.querySelectorAll("br")) br.replaceWith("\n");
  if (root.textContent !== text) root.textContent = text;
  return root;
}

function textRange(root: HTMLElement, start: number, end: number) {
  const range = document.createRange();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let offset = 0;
  let found = false;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const length = node.textContent?.length ?? 0;
    if (!found && start <= offset + length) {
      range.setStart(node, start - offset);
      found = true;
    }
    if (found && end <= offset + length) {
      range.setEnd(node, end - offset);
      return range;
    }
    offset += length;
  }
  return null;
}

export function splitRichText(
  text: string,
  markup: string | undefined,
  start: number,
  end: number,
) {
  if (!markup) return [];
  const root = richRoot(text, markup);
  return sliceAround(root, start, end);
}

function sliceAround(root: HTMLElement, start: number, end: number) {
  const selection = textRange(root, start, end);
  if (!selection) return [];
  const leading = document.createRange();
  leading.selectNodeContents(root);
  leading.setEnd(selection.startContainer, selection.startOffset);
  const trailing = document.createRange();
  trailing.selectNodeContents(root);
  trailing.setStart(selection.endContainer, selection.endOffset);
  return [leading, trailing].map((range) => {
    const fragment = document.createElement("div");
    fragment.append(range.cloneContents());
    return fragment.textContent ? fragment.innerHTML : undefined;
  });
}

export function linkAtSelection(
  text: string,
  markup: string | undefined,
  start: number,
  end: number,
) {
  if (!markup) return;
  const root = richRoot(text, markup);
  const prefix = document.createRange();
  for (const link of root.querySelectorAll<HTMLAnchorElement>("a[href]")) {
    prefix.selectNodeContents(root);
    prefix.setEndBefore(link);
    const from = prefix.toString().length;
    const to = from + (link.textContent?.length ?? 0);
    if (from <= start && end <= to)
      return { start: from, end: to, href: link.href };
  }
}

export function richTextAfterEdit(
  previous: string,
  markup: string | undefined,
  next: string,
) {
  if (!markup || previous === next) return markup;
  let start = 0;
  let oldEnd = previous.length;
  let newEnd = next.length;
  while (start < oldEnd && start < newEnd && previous[start] === next[start])
    start++;
  while (
    oldEnd > start &&
    newEnd > start &&
    previous[oldEnd - 1] === next[newEnd - 1]
  ) {
    oldEnd--;
    newEnd--;
  }
  const [before, after] = splitRichText(previous, markup, start, oldEnd);
  if (
    (start > 0 && before === undefined) ||
    (oldEnd < previous.length && after === undefined)
  ) {
    return undefined;
  }
  const plain = escapeText(next);
  const richText =
    (before ?? "") + escapeText(next.slice(start, newEnd)) + (after ?? "");
  if (richText === plain) return undefined;
  const verify = document.createElement("div");
  verify.innerHTML = richText;
  for (const br of verify.querySelectorAll("br")) br.replaceWith("\n");
  return verify.textContent === next ? richText : undefined;
}

export function insertLink(
  text: string,
  markup: string | undefined,
  caret: number,
  label: string,
  href: string,
) {
  const [before, after] = splitRichText(text, markup, caret, caret);
  return {
    text: text.slice(0, caret) + label + text.slice(caret),
    richText:
      (before ?? escapeText(text.slice(0, caret))) +
      '<a href="' +
      escapeText(href) +
      '">' +
      escapeText(label) +
      "</a>" +
      (after ?? escapeText(text.slice(caret))),
  };
}

/** Links start..end and rewrites its words, keeping styles that cover all of them. */
export function relabelLink(
  text: string,
  markup: string | undefined,
  start: number,
  end: number,
  label: string,
  href: string,
) {
  const root = richRoot(
    text,
    formatSelection(text, markup, start, end, "a", href),
  );
  let target: Element | null | undefined = textRange(
    root,
    start,
    end,
  )?.endContainer.parentElement?.closest("a");
  if (!target) return;
  while (target.childNodes.length === 1 && target.firstElementChild)
    target = target.firstElementChild;
  target.textContent = label;
  return {
    text: text.slice(0, start) + label + text.slice(end),
    richText: sanitizedRichText(root.innerHTML),
  };
}

const tagToFormat: Record<string, Format> = {
  STRONG: "strong",
  B: "strong",
  EM: "em",
  I: "em",
  U: "u",
  S: "s",
  CODE: "code",
  A: "a",
};

export function activeFormatsAtSelection(
  text: string,
  markup: string | undefined,
  start: number,
  end: number,
): Set<Format> {
  const active = new Set<Format>();
  if (!markup || typeof document === "undefined") return active;
  const root = richRoot(text, markup);
  const probe = start === end ? Math.max(0, start - 1) : start;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let offset = 0;
  let target: Node | null = null;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const length = node.textContent?.length ?? 0;
    if (length > 0 && offset + length > probe) {
      target = node;
      break;
    }
    offset += length;
  }
  if (!target) return active;
  for (
    let el: Node | null = target.parentNode;
    el instanceof Element && el !== root;
    el = el.parentElement
  ) {
    const fmt = tagToFormat[el.tagName];
    if (fmt) active.add(fmt);
  }
  return active;
}

const inlineShortcutPatterns: {
  pattern: RegExp;
  tag: "strong" | "em" | "s" | "code";
}[] = [
  {
    pattern: /(^|[\s([{"'])\*\*([^\s*](?:[^*\n]*[^\s*])?)\*\*$/,
    tag: "strong",
  },
  { pattern: /(^|[\s([{"'])\*([^\s*](?:[^*\n]*[^\s*])?)\*$/, tag: "strong" },
  { pattern: /(^|[\s([{"'])_([^\s_](?:[^_\n]*[^\s_])?)_$/, tag: "em" },
  { pattern: /(^|[\s([{"'])~([^\s~](?:[^~\n]*[^\s~])?)~$/, tag: "s" },
  { pattern: /(^|[\s([{"'])`([^\s`](?:[^`\n]*[^\s`])?)`$/, tag: "code" },
];

export function applyInlineShortcut(
  text: string,
  markup: string | undefined,
  caret: number,
): { text: string; richText: string; caret: number } | null {
  const beforeCaret = text.slice(0, caret);
  for (const { pattern, tag } of inlineShortcutPatterns) {
    const match = pattern.exec(beforeCaret);
    if (!match) continue;
    const lead = match[1];
    const inner = match[2];
    const tokenStart = match.index + lead.length;
    const afterCaret = text.slice(caret);
    const nextText = text.slice(0, tokenStart) + inner + afterCaret;
    const [before, after] = splitRichText(text, markup, tokenStart, caret);
    const richText =
      (before ?? escapeText(text.slice(0, tokenStart))) +
      `<${tag}>${escapeText(inner)}</${tag}>` +
      (after ?? escapeText(afterCaret));
    return {
      text: nextText,
      richText,
      caret: tokenStart + inner.length,
    };
  }
  return null;
}

export function formatSelection(
  text: string,
  markup: string | undefined,
  start: number,
  end: number,
  format: Format,
  href?: string,
) {
  const root = richRoot(text, markup);
  const range = textRange(root, start, end);
  if (!range || range.collapsed) return markup;

  const selected = document.createElement("div");
  selected.append(range.cloneContents());
  let ancestor = range.commonAncestorContainer;
  if (ancestor.nodeType === Node.TEXT_NODE && ancestor.parentNode)
    ancestor = ancestor.parentNode;
  for (
    let node: Node | null = ancestor;
    node instanceof Element && node !== root;
    node = node.parentElement
  ) {
    const wrapper = node.cloneNode(false) as Element;
    wrapper.append(...selected.childNodes);
    selected.append(wrapper);
  }

  const size = format === "small" || format === "normal" || format === "large";
  const selector = size ? 'small, span[data-size="large"]' : format;
  const isMark = !size && format !== "a";
  const walker = document.createTreeWalker(selected, NodeFilter.SHOW_TEXT);
  let allMarked = isMark;
  for (
    let node = walker.nextNode();
    allMarked && node;
    node = walker.nextNode()
  ) {
    if (node.textContent && !node.parentElement?.closest(selector))
      allMarked = false;
  }
  for (const element of selected.querySelectorAll(selector))
    element.replaceWith(...element.childNodes);
  if (format !== "normal" && !allMarked) {
    const element = document.createElement(
      format === "large" ? "span" : format,
    );
    if (format === "large") element.dataset.size = "large";
    if (format === "a" && href) element.setAttribute("href", href);
    element.append(...selected.childNodes);
    selected.append(element);
  }
  const [before, after] = sliceAround(root, start, end);
  const result = sanitizedRichText(
    (before ?? "") + selected.innerHTML + (after ?? ""),
  );
  return result === escapeText(text) ? undefined : result;
}
