import type { Draft } from "@/features/canvas/canvas-store";

export type PostSummary = {
  id: string;
  title: string;
  status: "draft" | "published" | "archived";
  updatedAt: string;
  featuredPosition: number | null;
  revision: number;
};

export type PostPage = { posts: PostSummary[]; cursor: string | null };

export type Post = Draft & {
  id: string;
  revision: number;
  status?: PostSummary["status"];
  slug?: string | null;
  firstPublishedAt?: string | null;
  featuredPosition?: number | null;
};
