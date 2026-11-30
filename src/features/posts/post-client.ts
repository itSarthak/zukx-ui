import type { Post } from "./posts";

export async function createPost(
  id: string,
  source?: { id: string; revision: number },
): Promise<Post> {
  const response = await fetch("/api/me/posts", {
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
