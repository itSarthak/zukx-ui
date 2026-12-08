import type { Metadata } from "next";
import { wallPath } from "./reader-links";
import type { PublicArticle, Wall } from "./reader-types";

const FALLBACK_SHARE_IMAGE_PATH = "/images/bento/bento-hero-studio.jpg";
const DEFAULT_ORIGIN = "http://localhost:3000";

function safeOrigin(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.origin;
    }
  } catch {
    // Ignore invalid URLs and fall back to the configured app origin.
  }
  return null;
}

export function resolveAppOrigin(preferredUrl?: string): string {
  return (
    safeOrigin(process.env.ZUKX_APP_ORIGIN) ??
    safeOrigin(preferredUrl) ??
    DEFAULT_ORIGIN
  );
}

function shareImageUrl(
  assetId: string | null | undefined,
  origin: string,
): string {
  const path = assetId ? `/media/${assetId}` : FALLBACK_SHARE_IMAGE_PATH;
  return new URL(path, origin).toString();
}

export function buildArticleMetadata(article: PublicArticle): Metadata {
  const origin = resolveAppOrigin(article.canonicalUrl);
  const firstImageBlock = article.blocks?.find(
    (block) => block.type === "image" && block.assetId,
  );
  const imageUrl = shareImageUrl(
    article.coverAssetId ?? firstImageBlock?.assetId,
    origin,
  );
  const description =
    article.description?.trim() ||
    (article.authorName
      ? `Read "${article.title}" by ${article.authorName} on ZUKX.`
      : `Read "${article.title}" on ZUKX.`);
  const url = article.canonicalUrl || origin;

  return {
    title: `${article.title} · ZUKX`,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "article",
      siteName: "ZUKX",
      title: article.title,
      description,
      url,
      publishedTime: article.firstPublishedAt || undefined,
      authors: article.authorName ? [article.authorName] : undefined,
      images: [
        {
          url: imageUrl,
          width: 1200,
          height: 630,
          alt: article.title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: article.title,
      description,
      images: [imageUrl],
    },
  };
}

export function buildWallMetadata(
  wall: Wall,
  tag?: string,
  cursor?: string,
): Metadata {
  const origin = resolveAppOrigin();
  const canonical = new URL(wallPath(wall.profile.handle, tag), origin);
  const imageUrl = shareImageUrl(
    wall.profile.wallCoverAssetId ?? wall.profile.profileImageAssetId,
    origin,
  );
  const description =
    wall.profile.bio?.trim() ||
    `Read ${wall.profile.name} (@${wall.profile.handle}) on ZUKX.`;

  return {
    title: `${wall.profile.name} · ZUKX`,
    description,
    ...(tag || cursor
      ? { robots: { index: false, follow: true } }
      : { alternates: { canonical } }),
    openGraph: {
      type: "profile",
      siteName: "ZUKX",
      title: wall.profile.name,
      description,
      url: canonical.toString(),
      images: [
        {
          url: imageUrl,
          width: 1200,
          height: 630,
          alt: wall.profile.name,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: wall.profile.name,
      description,
      images: [imageUrl],
    },
  };
}
