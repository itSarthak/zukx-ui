import Link from "next/link";
import { redirect } from "next/navigation";
import { currentAuthor } from "@/features/auth/current-author";
import { PostsDashboard } from "@/features/posts/PostsDashboard";
import type { PostPage } from "@/features/posts/posts";
import { quarkusFetch } from "@/shared/server/quarkus";

async function readPosts(
  authorId: string,
  cursor?: string,
): Promise<PostPage | null> {
  try {
    const query = cursor ? "?" + new URLSearchParams({ cursor }) : "";
    const response = await quarkusFetch("/api/v1/me/posts" + query, {
      authorId,
    });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}

export default async function PostsPage({
  searchParams,
}: {
  searchParams: Promise<{ cursor?: string }>;
}) {
  const profile = await currentAuthor();
  if (!profile)
    return (
      <main>
        <h1>Posts are unavailable</h1>
        <Link href="/posts">Try again</Link>
      </main>
    );
  if (!profile.sampleCompleted || !profile.handle) redirect("/onboarding");
  const { cursor } = await searchParams;
  const page = await readPosts(profile.id, cursor);
  if (!page)
    return (
      <main>
        <h1>Posts are unavailable</h1>
        <Link href="/posts">Try again</Link>
      </main>
    );
  return (
    <PostsDashboard
      posts={page.posts}
      next={page.cursor}
      handle={profile.handle}
      profile={profile}
    />
  );
}
