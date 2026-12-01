import { readRequestSession } from "@/features/auth/session";
import {
  clearHoneypotState,
  getHoneypotSnapshot,
  isHoneypotAdmin,
} from "@/shared/server/honeypot";
import { safeError } from "@/shared/server/quarkus";
import { sameOriginMutation } from "@/shared/server/request-guard";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  const authorId = readRequestSession(request);
  if (!authorId) return safeError(401);
  if (!isHoneypotAdmin(authorId)) return safeError(403);

  return Response.json(getHoneypotSnapshot(), {
    headers: { "cache-control": "no-store" },
  });
}

export async function DELETE(request: Request): Promise<Response> {
  if (!sameOriginMutation(request)) return safeError(403);

  const authorId = readRequestSession(request);
  if (!authorId) return safeError(401);
  if (!isHoneypotAdmin(authorId)) return safeError(403);

  const ip = new URL(request.url).searchParams.get("ip");
  const result = clearHoneypotState(ip);
  return Response.json(result, {
    headers: { "cache-control": "no-store" },
  });
}
