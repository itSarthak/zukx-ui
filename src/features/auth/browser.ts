import { NextResponse } from "next/server";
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
