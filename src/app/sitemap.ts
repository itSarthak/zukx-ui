import type { MetadataRoute } from "next";
import { resolveAppOrigin } from "@/features/reader/social-metadata";
import { quarkusFetch } from "@/shared/server/quarkus";

export const dynamic = "force-dynamic";

interface SitemapPayload {
  authors?: Array<{ handle?: string }>;
  posts?: Array<{ handle?: string; slug?: string; lastModified?: string }>;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = resolveAppOrigin();
  const entries: MetadataRoute.Sitemap = [];

  const response = await quarkusFetch("/api/v1/reader/sitemap");
  if (!response.ok) {
    throw new Error(`Sitemap backend returned ${response.status}`);
  }
  const payload = (await response.json()) as SitemapPayload;

  for (const author of payload.authors ?? []) {
    if (!author.handle) continue;
    entries.push({
      url: new URL(`/@${author.handle}`, origin).toString(),
      changeFrequency: "weekly",
      priority: 0.7,
    });
  }

  for (const post of payload.posts ?? []) {
    if (!post.handle || !post.slug) continue;
    entries.push({
      url: new URL(`/@${post.handle}/${post.slug}`, origin).toString(),
      lastModified: post.lastModified ? new Date(post.lastModified) : undefined,
      changeFrequency: "weekly",
      priority: 0.9,
    });
  }

  return entries;
}
