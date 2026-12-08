import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { currentAuthor } from "@/features/auth/current-author";
import { Canvas } from "@/features/canvas/Canvas";
import type { Post } from "@/features/posts/posts";
import { quarkusRead } from "@/shared/server/quarkus";
import { uuid } from "@/shared/server/signed-token";

export const metadata: Metadata = {
  title: "Editor · ZUKX",
  robots: { index: false, follow: false },
};

export default async function CanvasPage({
  params,
  searchParams,
}: {
  params: Promise<{ postId: string }>;
  searchParams: Promise<{ preview?: string; publish?: string; tour?: string }>;
}) {
  const { postId } = await params;
  if (!uuid.test(postId)) notFound();
  const profile = await currentAuthor();
  if (!profile?.sampleCompleted) redirect("/onboarding");
  const { status, data } = await quarkusRead<Post>(
    "/api/v1/me/posts/" + postId,
    profile.id,
    "canvas_load",
  );
  if (status === 404) notFound();
  if (!data) throw new Error("Could not load draft");
  const resolved = await searchParams;
  return (
    <Canvas
      key={postId}
      post={data}
      authorHandle={profile.handle}
      previewLive={resolved.preview === "live"}
      openPublish={resolved.publish === "1"}
      startTour={resolved.tour === "1"}
    />
  );
}
