import { escapeText, sanitizedRichText } from "./clipboard";

export type Format = "strong" | "em" | "u" | "code" | "a" | "small" | "large";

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

export function formatSelection(
  text: string,
  markup: string | undefined,
  start: number,
  end: number,
  format: Format,
  href?: string,
) {
  const root = document.createElement("div");
  root.innerHTML = markup ? sanitizedRichText(markup) : escapeText(text);
  if (root.textContent !== text) root.textContent = text;
  const range = textRange(root, start, end);
  if (!range) return markup;
  const element = document.createElement(format === "large" ? "span" : format);
  if (format === "large") element.dataset.size = "large";
  if (format === "a" && href) element.setAttribute("href", href);
  element.append(range.extractContents());
  if (format === "a") {
    for (const link of element.querySelectorAll("a"))
      link.replaceWith(...link.childNodes);
  }
  range.insertNode(element);
  return sanitizedRichText(root.innerHTML);
}
