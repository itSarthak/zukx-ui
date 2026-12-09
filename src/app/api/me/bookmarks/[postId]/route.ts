import { routeHandler } from "@/features/engagement/api/bff";

export const dynamic = "force-dynamic";

const bookmark = routeHandler<{ postId: string }>({
  operation: "engagement_bookmarks",
  path: ({ postId }) => `/api/v1/me/bookmarks/${postId}`,
  auth: "required",
});

export { bookmark as PUT, bookmark as DELETE };
