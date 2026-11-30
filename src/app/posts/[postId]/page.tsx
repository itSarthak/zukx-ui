import { notFound, redirect } from "next/navigation";
import { currentAuthor } from "@/features/auth/current-author";
import { Canvas } from "@/features/canvas/Canvas";
import { quarkusFetch } from "@/shared/server/quarkus";
import { uuid } from "@/shared/server/signed-token";

export default async function CanvasPage({
  params,
  searchParams,
}: {
  params: Promise<{ postId: string }>;
  searchParams: Promise<{ preview?: string; publish?: string }>;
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
  const resolved = await searchParams;
  return (
    <Canvas
      key={postId}
      post={await response.json()}
      authorHandle={profile.handle}
      previewLive={resolved.preview === "live"}
      openPublish={resolved.publish === "1"}
    />
  );
}
