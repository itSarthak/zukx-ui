import { routeHandler } from "@/features/engagement/api/bff";

export const dynamic = "force-dynamic";

export const GET = routeHandler<{ postId: string; id: string }>({
  operation: "engagement_comments",
  path: ({ postId, id }) => `/api/v1/posts/${postId}/comments/${id}/context`,
  auth: "optional",
});
