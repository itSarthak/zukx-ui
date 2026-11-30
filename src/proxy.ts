import { NextResponse, type NextRequest } from "next/server";
import { appOrigin, cookieOptions } from "@/features/auth/browser";
import {
  issueSession,
  readRequestSession,
  sessionCookie,
} from "@/features/auth/session";

export function proxy(request: NextRequest) {
  const response = NextResponse.next();
  const authorId = readRequestSession(request);
  if (authorId) {
    response.cookies.set(
      sessionCookie,
      issueSession(authorId),
      cookieOptions(appOrigin(request)),
    );
  }
  return response;
}

export const config = {
  matcher: ["/posts/:path*", "/onboarding", "/api/me/:path*"],
};
