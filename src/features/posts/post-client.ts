import { fetchWithRetryToast } from "@/shared/ui/loading/retry-action";
import type { Post, PostPage } from "./posts";

export async function listPosts(cursor?: string): Promise<PostPage> {
  const query = cursor ? "?" + new URLSearchParams({ cursor }) : "";
  const response = await fetchWithRetryToast("/api/me/posts" + query, {
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Could not load posts.");
  return (await response.json()) as PostPage;
}

export async function createPost(
  id: string,
  source?: { id: string; revision: number },
): Promise<Post> {
  const response = await fetchWithRetryToast("/api/me/posts", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(source && { "If-Match": '"revision-' + source.revision + '"' }),
    },
    body: JSON.stringify({ id, ...(source && { copyFrom: source.id }) }),
  });
  if (!response.ok) throw new Error("Could not create post.");
  const post = (await response.json()) as Post;
  if (!/^[a-f0-9-]{36}$/.test(post.id)) throw new Error("Missing post ID.");
  return post;
}

export type LifecycleAction = "unpublish" | "archive" | "restore" | "delete";

export async function changePostStatus(
  id: string,
  revision: number,
  action: LifecycleAction,
): Promise<Post | null> {
  const target = "/api/me/posts/" + encodeURIComponent(id);
  const suffix = action === "unpublish" ? "/publication" : "/" + action;
  const response = await fetchWithRetryToast(
    target + (action === "delete" ? "" : suffix),
    {
      method: action === "unpublish" || action === "delete" ? "DELETE" : "POST",
      headers: { "If-Match": '"revision-' + revision + '"' },
    },
  );
  if (!response.ok) {
    throw new Error(
      response.status === 412
        ? "The post changed in another tab. Review the latest revision and try again."
        : action === "delete"
          ? "The post couldn’t be deleted. Try again."
          : "The post status could not be changed. Try again.",
    );
  }
  return action === "delete" ? null : ((await response.json()) as Post);
}

export type FeaturedPostState = {
  id: string;
  featuredPosition: number | null;
  revision: number;
};

export type FeaturedPositionResult = FeaturedPostState & {
  affected: FeaturedPostState[];
};

export async function setFeaturedPosition(
  id: string,
  revision: number,
  position: number | null,
  expectedOccupantId?: string | null,
): Promise<FeaturedPositionResult> {
  const response = await fetchWithRetryToast(
    "/api/me/posts/" + encodeURIComponent(id) + "/featured-position",
    {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "If-Match": '"revision-' + revision + '"',
      },
      body: JSON.stringify({
        position,
        ...(expectedOccupantId ? { expectedOccupantId } : {}),
      }),
    },
  );
  if (!response.ok) {
    throw new Error(
      response.status === 409 || response.status === 412
        ? "Featured slots changed in another session. Review the updated list and try again."
        : "The featured position could not be updated. Try again.",
    );
  }
  return (await response.json()) as FeaturedPositionResult;
}
