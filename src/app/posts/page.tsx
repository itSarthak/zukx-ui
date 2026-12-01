import Link from "next/link";
import { redirect } from "next/navigation";
import { currentAuthor } from "@/features/auth/current-author";
import { PostsDashboard } from "@/features/posts/PostsDashboard";
import type { PostPage } from "@/features/posts/posts";
import { quarkusRead } from "@/shared/server/quarkus";

async function readPosts(
  authorId: string,
  cursor?: string,
): Promise<PostPage | null> {
  const query = cursor ? "?" + new URLSearchParams({ cursor }) : "";
  const { data } = await quarkusRead<PostPage>(
    "/api/v1/me/posts" + query,
    authorId,
    "posts_list",
  );
  return data;
}

export default async function PostsPage({
  searchParams,
}: {
  searchParams: Promise<{ cursor?: string; tour?: string }>;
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
  const { cursor, tour } = await searchParams;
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
      startTour={tour === "1"}
    />
  );
}
