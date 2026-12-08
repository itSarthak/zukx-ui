import type { Metadata } from "next";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Posts · ZUKX",
  robots: { index: false, follow: false },
};

export default async function PostsRedirectPage({
  searchParams,
}: {
  searchParams: Promise<{ cursor?: string; tour?: string }>;
}) {
  const { cursor, tour } = await searchParams;
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);
  if (tour) params.set("tour", tour);
  const query = params.toString();
  redirect(query ? "/?" + query : "/");
}
