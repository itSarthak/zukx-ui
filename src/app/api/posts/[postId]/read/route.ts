import { routeHandler } from "@/features/engagement/api/bff";

export const dynamic = "force-dynamic";

/** Claims a completed read for a previously recorded view. */
export const POST = routeHandler<{ postId: string }>({
  operation: "readership_write",
  path: ({ postId }) => `/api/v1/posts/${postId}/read`,
  auth: "optional",
  readership: "read",
  forwardBody: true,
});
