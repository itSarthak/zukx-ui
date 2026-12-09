// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Article } from "@/features/reader/Article";
import type { PublicArticle } from "@/features/reader/reader-types";

const base: PublicArticle = {
  state: "public",
  handle: "mira",
  authorName: "Mira Writer",
  title: "Field notes",
  description: "A short deck",
  slug: "field-notes",
  firstPublishedAt: "2026-11-30T00:00:00Z",
  coverAssetId: null,
  canonicalUrl: "http://localhost:3000/@mira/field-notes",
  readerThemeCode: 1,
  wide: false,
  tags: [{ id: "t", label: "ink", slug: "ink" }],
  blocks: [
    { id: "h1", type: "heading", level: 2, text: "One" },
    { id: "p1", type: "text", text: "Body" },
    { id: "h2", type: "heading", level: 2, text: "Two" },
    { id: "h3", type: "heading", level: 2, text: "Three" },
  ],
} as unknown as PublicArticle;

beforeEach(() => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    })),
  );
  vi.stubGlobal(
    "fetch",
    vi.fn(() =>
      Promise.resolve(
        Response.json({ viewer: null, items: [], nextCursor: null }),
      ),
    ),
  );
});
afterEach(() => vi.unstubAllGlobals());

const article = (container: HTMLElement) => container.querySelector("article")!;
const kids = (container: HTMLElement) => [...article(container).children];
const label = (element: Element) =>
  element.getAttribute("aria-label") ?? element.id ?? element.tagName;

it("adds the engagement bar and comments after everything the article already had", () => {
  const without = render(<Article article={base} />).container;
  const before = kids(without).map((child) => child.outerHTML);
  without.remove();

  const { container } = render(
    <Article
      article={{ ...base, postId: "4d7c386b-809c-440b-b3e4-b45b793d50ae" }}
    />,
  );
  const after = kids(container);
  const added = after.slice(before.length);

  expect(after.slice(0, before.length).map((child) => child.outerHTML)).toEqual(
    before,
  );
  expect(added.map(label)).toEqual(["Article engagement", "comments"]);
});

it("keeps the floating outline and the single-column publication markup", () => {
  const { container } = render(
    <Article
      article={{ ...base, postId: "4d7c386b-809c-440b-b3e4-b45b793d50ae" }}
    />,
  );
  const publication = article(container);
  expect(publication.className).toMatch(/publication/);
  expect(publication.hasAttribute("data-wide")).toBe(false);
  expect(
    publication.querySelector('aside[aria-label="Floating article outline"]'),
  ).not.toBeNull();
  expect(
    publication.querySelector("[class*='publicationBody']"),
  ).not.toBeNull();
  // The bar and comments never wrap or reposition the article body into columns.
  const body = publication.querySelector("[class*='publicationBody']")!;
  expect(
    body.querySelector("#comments, [aria-label='Article engagement']"),
  ).toBeNull();
  expect(publication.querySelectorAll(":scope > *").length).toBeGreaterThan(5);
});

it("renders none of it for the owner preview", () => {
  const { container } = render(
    <Article
      owner
      article={{ ...base, postId: "4d7c386b-809c-440b-b3e4-b45b793d50ae" }}
    />,
  );
  expect(container.querySelector("#comments")).toBeNull();
  expect(
    container.querySelector("[aria-label='Article engagement']"),
  ).toBeNull();
});
