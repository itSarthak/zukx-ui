import { routeHandler } from "@/features/engagement/api/bff";

export const dynamic = "force-dynamic";

/** Who liked the article. The backend answers only for the article's author. */
export const GET = routeHandler<{ postId: string }>({
  operation: "engagement_likers",
  path: ({ postId }) => `/api/v1/posts/${postId}/likes`,
  auth: "required",
  query: ["cursor", "limit"],
});
