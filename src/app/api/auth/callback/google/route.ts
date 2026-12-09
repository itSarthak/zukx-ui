import {
  appOrigin,
  authRedirect,
  cookieOptions,
  readReturnPath,
  returnCookie,
  transactionCookie,
} from "@/features/auth/browser";
import { issueSession, sessionCookie } from "@/features/auth/session";
import { quarkusFetch, safeError } from "@/shared/server/quarkus";

export async function GET(request: Request) {
  const origin = appOrigin(request);
  const failed = authRedirect(new URL("/login?signin=failed", origin));
  failed.cookies.set(transactionCookie, "", cookieOptions(origin, 0));
  failed.cookies.set(returnCookie, "", cookieOptions(origin, 0));
  const params = new URL(request.url).searchParams;
  const code = params.get("code");
  const state = params.get("state");
  const prefix = transactionCookie + "=";
  const transactions = (request.headers.get("cookie") ?? "")
    .split(";")
    .map((cookie) => cookie.trim())
    .filter((cookie) => cookie.startsWith(prefix));
  if (params.has("error") || !code || !state || transactions.length !== 1) {
    safeError(401, null, "google_callback");
    return failed;
  }
  try {
    const response = await quarkusFetch(
      "/api/v1/internal/auth/google/complete",
      {
        method: "POST",
        authenticateService: true,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          code,
          state,
          transaction: transactions[0].slice(prefix.length),
        }),
      },
    );
    if (!response.ok) {
      safeError(
        response.status,
        response.headers.get("x-correlation-id"),
        "google_callback",
      );
      return failed;
    }
    const { authorId, setupStep } = await response.json();
    // A reader who signed in from an article goes back to it, even before author setup.
    const returnTo = readReturnPath(request);
    const redirect = authRedirect(
      new URL(returnTo ?? (setupStep === 5 ? "/" : "/onboarding"), origin),
    );
    redirect.cookies.set(
      sessionCookie,
      issueSession(authorId),
      cookieOptions(origin),
    );
    redirect.cookies.set(transactionCookie, "", cookieOptions(origin, 0));
    redirect.cookies.set(returnCookie, "", cookieOptions(origin, 0));
    return redirect;
  } catch {
    safeError(502, null, "google_callback");
    return failed;
  }
}
