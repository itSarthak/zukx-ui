import { readRequestSession } from "@/features/auth/session";
import { safeError } from "@/shared/server/quarkus";
import { sameOriginMutation } from "@/shared/server/request-guard";
import { signToken, signingKey } from "@/shared/server/signed-token";

export const dynamic = "force-dynamic";

const LIFETIME_SECONDS = 300;

/**
 * Mints the short-lived token the browser uses to join its own private Realtime topic. It is
 * signed here with the Supabase-trusted key and Quarkus is never involved. The subject and
 * topic come only from the session, never from the request, so a token cannot be minted for
 * another account.
 */
export async function POST(request: Request): Promise<Response> {
  if (!sameOriginMutation(request)) return safeError(403);
  try {
    const account = readRequestSession(request);
    if (!account) return safeError(401);
    const issuedAt = Math.floor(Date.now() / 1000);
    const expiresAt = issuedAt + LIFETIME_SECONDS;
    const token = signToken(
      {
        sub: account,
        role: "authenticated",
        aud: "authenticated",
        iat: issuedAt,
        exp: expiresAt,
      },
      signingKey("ZUKX_SUPABASE_JWT_SECRET"),
    );
    return Response.json(
      {
        token,
        expiresAt: new Date(expiresAt * 1000).toISOString(),
        topic: `notifications:${account}`,
      },
      {
        headers: {
          "cache-control": "no-store",
          "x-content-type-options": "nosniff",
        },
      },
    );
  } catch {
    return safeError(500, null, "engagement_notifications");
  }
}
