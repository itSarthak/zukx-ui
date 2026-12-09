import { routeHandler } from "@/features/engagement/api/bff";

export const dynamic = "force-dynamic";

export const GET = routeHandler<Record<string, never>>({
  operation: "engagement_bookmarks",
  path: () => "/api/v1/me/bookmarks",
  auth: "required",
  query: ["filter", "cursor", "limit"],
});
