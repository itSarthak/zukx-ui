import type { Block } from "@/features/canvas/blocks/block-registry";

export type Tag = { slug: string; label: string };
export type ReaderProfile = {
  handle: string;
  name: string;
  bio: string;
  profileImageAssetId: string | null;
  wallCoverAssetId: string | null;
};
export type Card = {
  title: string;
  slug: string;
  firstPublishedAt: string;
  description: string;
  summary: string;
  coverAssetId: string | null;
  position: number | null;
  firstTag: string | null;
  ownerPostId?: string;
};
export type Wall = {
  state: "public";
  profile: ReaderProfile;
  total: number;
  featured: Card[];
  posts: Card[];
  tags: Tag[];
  cursor: string | null;
};
export type PublicArticle = {
  state: "public";
  /** Needed to load engagement; absent only in the owner preview. */
  postId?: string;
  handle: string;
  authorName: string;
  title: string;
  description: string;
  slug: string;
  firstPublishedAt: string;
  coverAssetId: string | null;
  canonicalUrl: string;
  readerThemeCode: number;
  wide: boolean;
  tags: Tag[];
  blocks: Block[];
  /** Lifetime unique readers; absent in the owner preview. */
  uniqueViews?: number;
  /** Estimated reading time in seconds for a published article. */
  readSeconds?: number;
  /** Active seconds a reader needs before a read counts; set by the backend. */
  readThresholdSeconds?: number;
};
export type ReaderNotice =
  | { state: "missing" }
  | { state: "private" | "moved"; handle: string };
