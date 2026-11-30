import { expect, it, vi } from "vitest";
import { readArticle, readWall } from "@/features/reader/reader-api";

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
