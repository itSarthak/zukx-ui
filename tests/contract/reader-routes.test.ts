import { expect, it, vi } from "vitest";
import WallPage, {
  generateMetadata as wallMetadata,
} from "@/app/(public)/[authorHandle]/page";
import ArticlePage, {
  generateMetadata as articleMetadata,
} from "@/app/(public)/[authorHandle]/[blogSlug]/page";
import { readArticle, readWall } from "@/features/reader/reader-api";
import { ReaderMessage } from "@/features/reader/ReaderMessage";

it("only fetches exact author paths and uses a fresh signed-out request", async () => {
  const fetcher = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(
      Response.json({ state: "private", handle: "fieldnotes" }),
    );
  try {
    expect(await readWall("fieldnotes")).toEqual({ state: "missing" });
    expect(fetcher).not.toHaveBeenCalled();
    expect(await readArticle("@fieldnotes", "sample-post")).toEqual({
      state: "private",
      handle: "fieldnotes",
    });
    expect(fetcher).toHaveBeenCalledWith(
      expect.objectContaining({
        pathname: "/api/v1/reader/authors/fieldnotes/posts/sample-post",
      }),
      expect.objectContaining({ cache: "no-store" }),
    );
  } finally {
    fetcher.mockRestore();
  }
});

it("rechecks previously visited public routes before rendering private metadata or content", async () => {
  const handle = "fieldnotes";
  const privateState = { state: "private", handle };
  const wall = {
    params: Promise.resolve({ authorHandle: "@" + handle }),
    searchParams: Promise.resolve({ tag: "writing" }),
  };
  const article = {
    params: Promise.resolve({ authorHandle: "@" + handle, blogSlug: "sample" }),
  };
  const send = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(
      Response.json({
        state: "public",
        profile: { handle, name: "Author name", bio: "Author bio" },
      }),
    )
    .mockResolvedValueOnce(
      Response.json({
        state: "public",
        title: "Published title",
        description: "Published description",
        canonicalUrl: "https://example.test/article",
      }),
    )
    .mockImplementation(async () => Response.json(privateState));
  try {
    expect(await wallMetadata(wall)).toMatchObject({
      description: "Author bio",
    });
    expect(await articleMetadata(article)).toMatchObject({
      description: "Published description",
    });
    for (const metadata of [
      await wallMetadata(wall),
      await articleMetadata(article),
    ]) {
      expect(metadata).toEqual({
        title: "This account is private.",
        robots: { index: false, follow: false },
      });
    }
    for (const page of [await WallPage(wall), await ArticlePage(article)]) {
      expect(page.type).toBe(ReaderMessage);
      expect(page.props).toEqual({ notice: privateState });
    }
    expect(send).toHaveBeenCalledTimes(6);
    expect(
      send.mock.calls.every(([, options]) => options?.cache === "no-store"),
    ).toBe(true);
  } finally {
    send.mockRestore();
  }
});

it("accepts percent-encoded @ handles passed by Next.js dynamic route params", async () => {
  const fetcher = vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (url) => {
      const path = url instanceof URL ? url.pathname : String(url);
      if (path.endsWith("/posts/sample-post")) {
        return Response.json({
          state: "public",
          handle: "fieldnotes",
          authorName: "Field Notes",
          slug: "sample-post",
          title: "Sample post",
          description: "Summary",
          firstPublishedAt: "2026-11-30T00:00:00Z",
          coverAssetId: null,
          canonicalUrl: "http://localhost:3000/@fieldnotes/sample-post",
          readerThemeCode: 2,
          wide: false,
          tags: [],
          blocks: [{ id: "b1", type: "text", text: "Hello" }],
        });
      }
      return Response.json({
        state: "public",
        profile: {
          handle: "fieldnotes",
          name: "Field Notes",
          bio: "",
          profileImageAssetId: null,
          wallCoverAssetId: null,
        },
        total: 1,
        featured: [],
        posts: [],
        tags: [],
        cursor: null,
      });
    });
  try {
    const wall = await WallPage({
      params: Promise.resolve({ authorHandle: "%40fieldnotes" }),
      searchParams: Promise.resolve({}),
    });
    expect(wall.type).not.toBe(ReaderMessage);

    const article = await ArticlePage({
      params: Promise.resolve({
        authorHandle: "%40fieldnotes",
        blogSlug: "sample-post",
      }),
    });
    expect(article.type).not.toBe(ReaderMessage);

    expect(await readWall("%2540fieldnotes")).toEqual({ state: "missing" });
  } finally {
    fetcher.mockRestore();
  }
});

it("accepts percent-encoded @ handles passed by Next.js dynamic route params", async () => {
  const fetcher = vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (url) => {
      const path = url instanceof URL ? url.pathname : String(url);
      if (path.endsWith("/posts/sample-post")) {
        return Response.json({
          state: "public",
          handle: "fieldnotes",
          authorName: "Field Notes",
          slug: "sample-post",
          title: "Sample post",
          description: "Summary",
          firstPublishedAt: "2026-11-30T00:00:00Z",
          coverAssetId: null,
          canonicalUrl: "http://localhost:3000/@fieldnotes/sample-post",
          readerThemeCode: 2,
          wide: false,
          tags: [],
          blocks: [{ id: "b1", type: "text", text: "Hello" }],
        });
      }
      return Response.json({
        state: "public",
        profile: {
          handle: "fieldnotes",
          name: "Field Notes",
          bio: "",
          profileImageAssetId: null,
          wallCoverAssetId: null,
        },
        total: 1,
        featured: [],
        posts: [],
        tags: [],
        cursor: null,
      });
    });
  try {
    const wall = await WallPage({
      params: Promise.resolve({ authorHandle: "%40fieldnotes" }),
      searchParams: Promise.resolve({}),
    });
    expect(wall.type).not.toBe(ReaderMessage);

    const article = await ArticlePage({
      params: Promise.resolve({
        authorHandle: "%40fieldnotes",
        blogSlug: "sample-post",
      }),
    });
    expect(article.type).not.toBe(ReaderMessage);

    expect(await readWall("%2540fieldnotes")).toEqual({ state: "missing" });
  } finally {
    fetcher.mockRestore();
  }
});

it("builds Open Graph and Twitter Card metadata with absolute thumbnail URLs for social sharing", async () => {
  const coverId = "11111111-1111-4111-8111-111111111111";
  const fetcher = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
    Response.json({
      state: "public",
      handle: "fieldnotes",
      authorName: "Field Notes",
      slug: "sample-post",
      title: "Sample post",
      description: "Shareable summary",
      firstPublishedAt: "2026-11-30T00:00:00Z",
      coverAssetId: coverId,
      canonicalUrl: "https://zukx.example/@fieldnotes/sample-post",
      readerThemeCode: 2,
      wide: false,
      tags: [],
      blocks: [],
    }),
  );
  try {
    const metadata = await articleMetadata({
      params: Promise.resolve({
        authorHandle: "@fieldnotes",
        blogSlug: "sample-post",
      }),
    });
    expect(metadata.openGraph).toMatchObject({
      type: "article",
      siteName: "ZUKX",
      title: "Sample post",
      description: "Shareable summary",
      url: "https://zukx.example/@fieldnotes/sample-post",
      images: [
        {
          url: `https://zukx.example/media/${coverId}`,
          width: 1200,
          height: 630,
          alt: "Sample post",
        },
      ],
    });
    expect(metadata.twitter).toMatchObject({
      card: "summary_large_image",
      title: "Sample post",
      description: "Shareable summary",
      images: [`https://zukx.example/media/${coverId}`],
    });
  } finally {
    fetcher.mockRestore();
  }
});
