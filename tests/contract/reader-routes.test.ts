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
