import { routeHandler } from "@/features/engagement/api/bff";

export const dynamic = "force-dynamic";

const like = routeHandler<{ postId: string; id: string }>({
  operation: "engagement_comments",
  path: ({ postId, id }) => `/api/v1/posts/${postId}/comments/${id}/like`,
  auth: "required",
});

export { like as PUT, like as DELETE };
