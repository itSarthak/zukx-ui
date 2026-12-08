import { NextResponse, type NextRequest } from "next/server";
import { appOrigin, cookieOptions } from "@/features/auth/browser";
import {
  issueSession,
  readRequestSession,
  sessionCookie,
} from "@/features/auth/session";
import {
  buildBlockedResponse,
  checkAndRecordBlockedRequest,
  HONEYPOT_INSPECT_PATH,
  HONEYPOT_TRAP_PATH,
  isHoneypotAdmin,
} from "@/shared/server/honeypot";

function shouldRenewSession(pathname: string): boolean {
  return (
    pathname === "/" ||
    pathname === "/onboarding" ||
    pathname === "/posts" ||
    pathname.startsWith("/posts/") ||
    pathname === "/api/me" ||
    pathname.startsWith("/api/me/")
  );
}

export function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  if (pathname === HONEYPOT_INSPECT_PATH) {
    const adminId = readRequestSession(request);
    if (adminId && isHoneypotAdmin(adminId)) {
      const response = NextResponse.next();
      response.cookies.set(
        sessionCookie,
        issueSession(adminId),
        cookieOptions(appOrigin(request)),
      );
      return response;
    }
  }

  // Let the trap handler itself record trap_hit instead of double-counting as request_dropped.
  if (
    pathname !== HONEYPOT_TRAP_PATH &&
    checkAndRecordBlockedRequest(request)
  ) {
    return buildBlockedResponse(request);
  }

  if (pathname === "/login" && readRequestSession(request)) {
    return NextResponse.redirect(new URL("/", appOrigin(request)));
  }

  const response = NextResponse.next();
  if (shouldRenewSession(pathname)) {
    const authorId = readRequestSession(request);
    if (authorId) {
      response.cookies.set(
        sessionCookie,
        issueSession(authorId),
        cookieOptions(appOrigin(request)),
      );
    }
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|prototype/).*)",
  ],
};
