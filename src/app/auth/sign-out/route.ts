import {
  appOrigin,
  authRedirect,
  cookieOptions,
} from "@/features/auth/browser";
import { sessionCookie } from "@/features/auth/session";
import { safeError } from "@/shared/server/quarkus";
import { sameOriginMutation } from "@/shared/server/request-guard";

export function POST(request: Request) {
  if (!sameOriginMutation(request)) return safeError(403);
  const origin = appOrigin(request);
  const response = authRedirect(new URL("/login", origin));
  response.cookies.set(sessionCookie, "", cookieOptions(origin, 0));
  return response;
}
