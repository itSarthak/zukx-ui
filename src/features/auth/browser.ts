import { NextResponse } from "next/server";
import {
  signToken,
  signingKey,
  verifyToken,
} from "@/shared/server/signed-token";
import { sessionDuration } from "./session";

export const transactionCookie = "zukx_oauth";

export function appOrigin(request: Request): string {
  return new URL(process.env.ZUKX_APP_ORIGIN ?? request.url).origin;
}

export function cookieOptions(origin: string, maxAge = sessionDuration) {
  return {
    httpOnly: true,
    secure: origin.startsWith("https:"),
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}

export function authRedirect(target: URL) {
  return NextResponse.redirect(target, {
    status: 303,
    headers: { "cache-control": "no-store", "referrer-policy": "no-referrer" },
  });
}

export const returnCookie = "zukx_oauth_return";
const returnScope = "zukx-oauth-return";
const returnLifetime = 300;
const safePath = /^\/(?![/\\])[A-Za-z0-9\-._~!$&'()*+,;=:@%/?#]*$/;

/** A same-origin relative path, or `null`. Rejects `//`, schemes, backslashes, and controls. */
export function safeReturnPath(value: string | null): string | null {
  return value !== null && value.length <= 512 && safePath.test(value)
    ? value
    : null;
}

/** Seals the validated path so the callback can trust it without a query parameter. */
export function signReturnPath(path: string): string {
  return signToken(
    {
      aud: returnScope,
      rt: path,
      exp: Math.floor(Date.now() / 1000) + returnLifetime,
    },
    signingKey("ZUKX_SESSION_SECRET"),
  );
}

/** Reads the sealed path from the request's cookies; revalidates it on the way out. */
export function readReturnPath(request: Request): string | null {
  const prefix = returnCookie + "=";
  const matches = (request.headers.get("cookie") ?? "")
    .split(";")
    .map((cookie) => cookie.trim())
    .filter((cookie) => cookie.startsWith(prefix));
  if (matches.length !== 1) return null;
  const claims = verifyToken(
    matches[0].slice(prefix.length),
    signingKey("ZUKX_SESSION_SECRET"),
  ) as { aud?: unknown; rt?: unknown; exp?: unknown } | null;
  if (
    claims === null ||
    typeof claims !== "object" ||
    claims.aud !== returnScope ||
    typeof claims.exp !== "number" ||
    claims.exp <= Math.floor(Date.now() / 1000) ||
    typeof claims.rt !== "string"
  ) {
    return null;
  }
  return safeReturnPath(claims.rt);
}
