import { routeHandler } from "@/features/engagement/api/bff";

export const dynamic = "force-dynamic";

/** Reading progress: deepest scroll so far and seconds of active time since the last ping. */
export const POST = routeHandler<{ postId: string }>({
  operation: "readership_write",
  path: ({ postId }) => `/api/v1/posts/${postId}/read-progress`,
  auth: "optional",
  visitor: true,
  forwardBody: true,
});
