import { redirect } from "next/navigation";
import { currentAuthor } from "@/features/auth/current-author";

export default async function PostsPage() {
  const profile = await currentAuthor();
  if (!profile)
    return (
      <main>
        <h1>Posts are unavailable</h1>
        <a href="/posts">Try again</a>
      </main>
    );
  if (!profile.sampleCompleted) redirect("/onboarding");
  return (
    <main className="mx-auto max-w-5xl p-8">
      <header className="mb-8 flex items-center justify-between">
        <p>@{profile.handle}</p>
        <form action="/auth/sign-out" method="post">
          <button type="submit">Sign out</button>
        </form>
      </header>
      <h1 className="text-3xl font-semibold">Posts</h1>
      <section className="mt-6 rounded-xl border border-[var(--zukx-color-border)] p-8 text-center">
        <h2 className="text-xl font-semibold">Your first post starts here.</h2>
        <p className="mt-2">You haven’t created any posts yet.</p>
      </section>
    </main>
  );
}
