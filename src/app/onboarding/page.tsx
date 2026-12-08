import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentAuthor } from "@/features/auth/current-author";
import { AuthorSetup } from "@/features/onboarding/AuthorSetup";
import { resolveAppOrigin } from "@/features/reader/social-metadata";
import { BackendWakeupFallback } from "@/shared/ui/loading/BackendWakeupFallback";

export const metadata: Metadata = {
  title: "Onboarding · ZUKX",
  robots: { index: false, follow: false },
};

export default async function OnboardingPage() {
  const profile = await currentAuthor();
  if (!profile) return <BackendWakeupFallback title="Setup is unavailable" />;
  if (profile.sampleCompleted) redirect("/");
  const wallOrigin = new URL(resolveAppOrigin()).host;
  return <AuthorSetup profile={profile} wallOrigin={wallOrigin} />;
}
