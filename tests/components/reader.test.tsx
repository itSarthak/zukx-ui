// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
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
  expect(screen.getByText("In this article")).toBeInTheDocument();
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
