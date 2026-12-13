import { routeHandler } from "@/features/engagement/api/bff";

export const dynamic = "force-dynamic";

/** Unique views for everyone; reads only when the caller is the article's author. */
export const GET = routeHandler<{ postId: string }>({
  operation: "readership_read",
  path: ({ postId }) => `/api/v1/posts/${postId}/readership`,
  auth: "optional",
});
