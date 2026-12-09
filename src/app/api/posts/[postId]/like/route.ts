import { routeHandler } from "@/features/engagement/api/bff";

export const dynamic = "force-dynamic";

const like = routeHandler<{ postId: string }>({
  operation: "engagement_like",
  path: ({ postId }) => `/api/v1/posts/${postId}/like`,
  auth: "required",
});

export { like as PUT, like as DELETE };
