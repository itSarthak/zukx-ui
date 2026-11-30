import {
  signToken,
  signingKey,
  uuid,
  verifyToken,
} from "@/shared/server/signed-token";

export const sessionCookie = "zukx_session";
export const sessionDuration = 24 * 60 * 60;
const scope = "zukx-browser";

export function issueSession(authorId: string): string {
  if (!uuid.test(authorId)) throw new Error("Invalid session identity");
  return signToken(
    {
      sub: authorId,
      aud: scope,
      exp: Math.floor(Date.now() / 1000) + sessionDuration,
    },
    signingKey("ZUKX_SESSION_SECRET"),
  );
}

export function readSessionValue(value: string): string | null {
  const claims = verifyToken(value, signingKey("ZUKX_SESSION_SECRET"));
  if (claims === null || typeof claims !== "object") return null;
  const { sub, aud, exp } = claims as {
    sub?: unknown;
    aud?: unknown;
    exp?: unknown;
  };
  if (
    aud !== scope ||
    typeof sub !== "string" ||
    !uuid.test(sub) ||
    typeof exp !== "number" ||
    !Number.isSafeInteger(exp) ||
    exp <= Math.floor(Date.now() / 1000)
  ) {
    return null;
  }
  return sub;
}

export function readRequestSession(request: Request): string | null {
  const cookies = request.headers.get("cookie")?.split(";") ?? [];
  const prefix = sessionCookie + "=";
  const values = cookies
    .map((cookie) => cookie.trim())
    .filter((cookie) => cookie.startsWith(prefix));
  return values.length === 1
    ? readSessionValue(values[0].slice(prefix.length))
    : null;
}
