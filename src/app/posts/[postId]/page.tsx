import { notFound, redirect } from "next/navigation";
import { currentAuthor } from "@/features/auth/current-author";
import { Canvas } from "@/features/canvas/Canvas";
import { quarkusFetch } from "@/shared/server/quarkus";
import { uuid } from "@/shared/server/signed-token";

export default async function CanvasPage({
  params,
}: {
  params: Promise<{ postId: string }>;
}) {
  const { postId } = await params;
  if (!uuid.test(postId)) notFound();
  const profile = await currentAuthor();
  if (!profile?.sampleCompleted) redirect("/onboarding");
  const response = await quarkusFetch("/api/v1/me/posts/" + postId, {
    authorId: profile.id,
  });
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error("Could not load draft");
  return <Canvas post={await response.json()} />;
}
