import { routeHandler } from "@/features/engagement/api/bff";

export const dynamic = "force-dynamic";

/** Records that the visitor opened the article. Guests are counted by a first-party cookie. */
export const POST = routeHandler<{ postId: string }>({
  operation: "readership_write",
  path: ({ postId }) => `/api/v1/posts/${postId}/view`,
  auth: "optional",
  readership: "view",
});
