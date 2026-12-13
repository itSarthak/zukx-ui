import { appOrigin, cookieOptions } from "@/features/auth/browser";
import { uuid } from "@/shared/server/signed-token";

/** First-party cookie holding a random id for a guest, so a returning visitor counts once. */
export const visitorCookie = "zukx_vid";
/** A long life matters: a short one makes returning readers look like new visitors. */
const lifetime = 365 * 24 * 60 * 60;

/** The visitor id the browser sent, or `null` when absent or not a lowercase UUID. */
export function readVisitorCookie(request: Request): string | null {
  const prefix = visitorCookie + "=";
  for (const part of request.headers.get("cookie")?.split(";") ?? []) {
    const cookie = part.trim();
    if (!cookie.startsWith(prefix)) continue;
    const value = cookie.slice(prefix.length);
    return uuid.test(value) ? value : null;
  }
  return null;
}

/** A `Set-Cookie` value under the app's usual cookie policy (HttpOnly, Lax, Secure on https). */
function setCookie(value: string, request: Request, maxAge: number): string {
  const options = cookieOptions(appOrigin(request), maxAge);
  return [
    `${visitorCookie}=${value}`,
    `Path=${options.path}`,
    `Max-Age=${options.maxAge}`,
    ...(options.httpOnly ? ["HttpOnly"] : []),
    "SameSite=Lax",
    ...(options.secure ? ["Secure"] : []),
  ].join("; ");
}

export function visitorCookieHeader(id: string, request: Request): string {
  return setCookie(id, request, lifetime);
}

/**
 * Expires the cookie. Sent once a signed-in reader's guest history has been merged into their
 * account, so later requests stop carrying an id that no longer means anything.
 */
export function clearedVisitorCookieHeader(request: Request): string {
  return setCookie("", request, 0);
}
