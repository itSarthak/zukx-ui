import { redirect } from "next/navigation";
import { currentAuthor } from "@/features/auth/current-author";
import { AuthorSetup } from "@/features/onboarding/AuthorSetup";
import { BackendWakeupFallback } from "@/shared/ui/loading/BackendWakeupFallback";

export default async function OnboardingPage() {
  const profile = await currentAuthor();
  if (!profile) return <BackendWakeupFallback title="Setup is unavailable" />;
  if (profile.sampleCompleted) redirect("/");
  const wallOrigin = new URL(
    process.env.ZUKX_APP_ORIGIN ?? "http://localhost:3000",
  ).host;
  return <AuthorSetup profile={profile} wallOrigin={wallOrigin} />;
}
