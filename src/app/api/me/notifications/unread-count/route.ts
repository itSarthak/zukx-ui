import { routeHandler } from "@/features/engagement/api/bff";

export const dynamic = "force-dynamic";

export const GET = routeHandler<Record<string, never>>({
  operation: "engagement_notifications",
  path: () => "/api/v1/me/notifications/unread-count",
  auth: "required",
});
