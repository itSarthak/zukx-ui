import { routeHandler } from "@/features/engagement/api/bff";

export const dynamic = "force-dynamic";

export const PUT = routeHandler<{ id: string }>({
  operation: "engagement_notifications",
  path: ({ id }) => `/api/v1/me/notifications/${id}/read`,
  auth: "required",
});
