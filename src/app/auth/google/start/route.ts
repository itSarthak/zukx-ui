import {
  appOrigin,
  authRedirect,
  cookieOptions,
  returnCookie,
  safeReturnPath,
  signReturnPath,
  transactionCookie,
} from "@/features/auth/browser";
import { quarkusFetch, safeError } from "@/shared/server/quarkus";

export async function GET(request: Request) {
  const origin = appOrigin(request);
  const failed = authRedirect(new URL("/login?signin=failed", origin));
  failed.cookies.set(transactionCookie, "", cookieOptions(origin, 0));
  failed.cookies.set(returnCookie, "", cookieOptions(origin, 0));
  const params = new URL(request.url).searchParams;
  // Reader sign-in returns to the article; a path that is not strictly relative is ignored.
  const returnTo =
    params.get("intent") === "reader"
      ? safeReturnPath(params.get("returnTo"))
      : null;

  try {
    if (process.env.ZUKX_WARM_BACKEND_ON_SIGN_IN === "true") {
      const live = await quarkusFetch("/api/v1/health/live", {
        signal: AbortSignal.timeout(90_000),
      });
      if (live.status !== 204) {
        await live.body?.cancel();
        safeError(502, live.headers.get("x-correlation-id"), "google_warmup");
        return failed;
      }
    }

    const response = await quarkusFetch("/api/v1/internal/auth/google/start", {
      method: "POST",
      authenticateService: true,
    });
    if (!response.ok) {
      safeError(
        response.status,
        response.headers.get("x-correlation-id"),
        "google_start",
      );
      return failed;
    }
    const { authorizationUrl, transaction } = await response.json();
    const target = new URL(authorizationUrl);
    if (
      target.origin !== "https://accounts.google.com" ||
      target.pathname !== "/o/oauth2/v2/auth" ||
      target.username ||
      target.password ||
      target.searchParams.get("redirect_uri") !==
        origin + "/api/auth/callback/google" ||
      typeof transaction !== "string" ||
      !/^[A-Za-z0-9_-]{1,2048}$/.test(transaction)
    ) {
      throw new Error("Invalid OAuth start response");
    }
    const redirect = authRedirect(target);
    redirect.cookies.set(
      transactionCookie,
      transaction,
      cookieOptions(origin, 300),
    );
    redirect.cookies.set(
      returnCookie,
      returnTo ? signReturnPath(returnTo) : "",
      cookieOptions(origin, returnTo ? 300 : 0),
    );
    return redirect;
  } catch {
    safeError(502, null, "google_start");
    return failed;
  }
}
