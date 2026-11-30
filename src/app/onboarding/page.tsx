import Link from "next/link";
import { redirect } from "next/navigation";
import { currentAuthor } from "@/features/auth/current-author";
import { AuthorSetup } from "@/features/onboarding/AuthorSetup";

export default async function OnboardingPage() {
  const profile = await currentAuthor();
  if (!profile)
    return (
      <main>
        <h1>Setup is unavailable</h1>
        <Link href="/onboarding">Try again</Link>
      </main>
    );
  if (profile.sampleCompleted) redirect("/posts");
  const wallOrigin = new URL(
    process.env.ZUKX_APP_ORIGIN ?? "http://localhost:3000",
  ).host;
  return <AuthorSetup profile={profile} wallOrigin={wallOrigin} />;
}
