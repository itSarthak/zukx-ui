import { routeHandler } from "@/features/engagement/api/bff";

export const dynamic = "force-dynamic";

export const POST = routeHandler<Record<string, never>>({
  operation: "engagement_notifications",
  path: () => "/api/v1/me/notifications/read-all",
  auth: "required",
  forwardBody: true,
});
