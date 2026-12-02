// @vitest-environment jsdom
import { act, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { Article } from "@/features/reader/Article";
import { AuthorWall } from "@/features/reader/AuthorWall";

const profile = {
  handle: "fieldnotes",
  name: "Alex Morgan",
  bio: "Field notes",
  profileImageAssetId: null,
  wallCoverAssetId: null,
};
const post = {
  title: "A public post",
  slug: "public-post",
  firstPublishedAt: "2025-01-01T00:00:00Z",
  description: "Author description",
  summary: "Derived excerpt",
  coverAssetId: null,
  position: 1,
  firstTag: "Writing",
};
const tags = [{ slug: "writing", label: "Writing" }];

it("uses the public wall links and keeps the authored description separate from the title excerpt", () => {
  render(
    <AuthorWall
      wall={{
        state: "public",
        profile,
        total: 1,
        featured: [post],
        posts: [post],
        tags,
        cursor: null,
      }}
    />,
  );
  expect(
    screen.getByRole("heading", { name: "Alex Morgan" }),
  ).toBeInTheDocument();
  expect(screen.getAllByText("@fieldnotes").length).toBeGreaterThanOrEqual(1);
  expect(screen.getAllByText("Author description")).toHaveLength(2);
  expect(screen.getByText("Derived excerpt")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Writing" })).toHaveAttribute(
    "href",
    "/@fieldnotes?tag=writing",
  );
});

it("shows an outline with three headings, a fallback subtitle and scoped tag links", () => {
  const { container } = render(
    <Article
      article={{
        ...post,
        state: "public",
        handle: profile.handle,
        authorName: profile.name,
        canonicalUrl: "https://example.test/@fieldnotes/public-post",
        readerThemeCode: 1,
        wide: true,
        tags,
        blocks: ["One", "Two", "Three"].map((text, index) => ({
          id: "h" + index,
          type: "heading",
          text,
        })),
      }}
    />,
  );
  expect(screen.getByText("Author description")).toBeInTheDocument();
  expect(
    screen.getByText("In this article", { selector: "summary" }),
  ).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "ZUKX home" })).toHaveAttribute(
    "href",
    "/",
  );
  expect(screen.getByRole("link", { name: "@fieldnotes" })).toHaveAttribute(
    "href",
    "/@fieldnotes",
  );
  expect(screen.getByRole("link", { name: "Alex Morgan" })).toHaveAttribute(
    "href",
    "/@fieldnotes",
  );
  expect(screen.getByRole("link", { name: "Writing" })).toHaveAttribute(
    "href",
    "/@fieldnotes?tag=writing",
  );
  const header = container.querySelector("header");
  const lastHeaderButton = header?.querySelector("button:last-child");
  expect(lastHeaderButton).toHaveAttribute("aria-label", "Use dark theme");
});

it("shows In this article and floating scrollspy minimap for headings and subheadings", () => {
  const observers: Array<{
    cb: IntersectionObserverCallback;
    targets: Element[];
  }> = [];
  class MockIntersectionObserver {
    private record: { cb: IntersectionObserverCallback; targets: Element[] };
    constructor(cb: IntersectionObserverCallback) {
      this.record = { cb, targets: [] };
      observers.push(this.record);
    }
    observe = (el: Element) => {
      this.record.targets.push(el);
    };
    disconnect = vi.fn();
    unobserve = vi.fn();
    takeRecords = () => [];
  }
  vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);

  const { container } = render(
    <Article
      article={{
        ...post,
        state: "public",
        handle: profile.handle,
        authorName: profile.name,
        canonicalUrl: "https://example.test/@fieldnotes/public-post",
        readerThemeCode: 1,
        wide: false,
        tags,
        blocks: [
          { id: "h1", type: "heading", text: "Introduction" },
          { id: "h2", type: "subheading", text: "Deep dive" },
        ],
      }}
    />,
  );

  expect(
    screen.getByText("In this article", { selector: "summary" }),
  ).toBeInTheDocument();
  const floating = container.querySelector(
    'aside[aria-label="Floating article outline"]',
  );
  expect(floating).toHaveAttribute("data-visible", "false");
  expect(floating?.querySelectorAll("a")).toHaveLength(2);
  expect(floating?.querySelectorAll("a")[1]).toHaveAttribute("data-depth", "2");

  const details = container.querySelector("details")!;
  const inlineObserver = observers.find((o) => o.targets.includes(details));
  act(() => {
    inlineObserver?.cb(
      [
        {
          target: details,
          isIntersecting: false,
          boundingClientRect: new DOMRect(0, -120, 400, 40),
        } as unknown as IntersectionObserverEntry,
      ],
      {} as IntersectionObserver,
    );
  });

  expect(floating).toHaveAttribute("data-visible", "true");
});
