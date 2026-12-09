import { routeHandler } from "@/features/engagement/api/bff";

export const dynamic = "force-dynamic";

export const GET = routeHandler<{ postId: string }>({
  operation: "engagement_read",
  path: ({ postId }) => `/api/v1/posts/${postId}/engagement`,
  auth: "optional",
});
