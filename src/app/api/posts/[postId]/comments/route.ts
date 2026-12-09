import { routeHandler } from "@/features/engagement/api/bff";

export const dynamic = "force-dynamic";

export const GET = routeHandler<{ postId: string }>({
  operation: "engagement_comments",
  path: ({ postId }) => `/api/v1/posts/${postId}/comments`,
  auth: "optional",
  query: ["cursor", "limit", "parentId"],
});

export const POST = routeHandler<{ postId: string }>({
  operation: "engagement_comments",
  path: ({ postId }) => `/api/v1/posts/${postId}/comments`,
  auth: "required",
  forwardBody: true,
});
