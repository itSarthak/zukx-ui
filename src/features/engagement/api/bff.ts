import { randomUUID } from "node:crypto";
import { readRequestSession } from "@/features/auth/session";
import { isbot } from "isbot";
import {
  readershipCountsAllowed,
  readershipLimit,
  readershipRatePeriod,
} from "@/features/readership/rate-limit";
import {
  clearedVisitorCookieHeader,
  readVisitorCookie,
  visitorCookieHeader,
} from "@/features/readership/visitor-cookie";
import { quarkusFetch, safeError } from "@/shared/server/quarkus";
import { sameOriginMutation } from "@/shared/server/request-guard";
import { uuid } from "@/shared/server/signed-token";

export type EngagementRoute = {
  /** Stable operation name for sanitized logs, e.g. `engagement_like`. */
  operation: string;
  /** Backend path with already validated ids, e.g. `/api/v1/posts/<uuid>/like`. */
  backendPath: string;
  /** `required` needs a session; `optional` serves guests without viewer state. */
  auth: "required" | "optional";
  /** Query parameters that may be forwarded. Everything else is dropped. */
  query?: readonly string[];
  /** Forward the JSON body (identity fields are stripped). */
  forwardBody?: boolean;
  /** Readership writes carry the signed guest id; only a view can issue one. */
  readership?: "view" | "read";
  /** The author's readership counts, limited per account. */
  readershipCounts?: boolean;
};

// Identity the caller must never choose. The actor is always the session account.
const callerIdentityFields = new Set([
  "authorid",
  "actorid",
  "recipientid",
  "userid",
  "accountid",
  "sub",
]);
const maxBody = 64 * 1024;

/** Returns the values when every one is a lowercase UUID; otherwise `null`. */
export function pathUuids<T extends Record<string, string>>(
  values: T,
): T | null {
  return Object.values(values).every((value) => uuid.test(value))
    ? values
    : null;
}

function stripIdentity(value: unknown): unknown {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return value;
  }
  return Object.fromEntries(
    Object.entries(value).filter(
      ([key]) => !callerIdentityFields.has(key.toLowerCase()),
    ),
  );
}

function failure(response: Response, operation: string): Response {
  const error = safeError(
    response.status,
    response.headers.get("x-correlation-id"),
    operation,
  );
  const retryAfter = response.headers.get("retry-after");
  if (retryAfter !== null && /^\d{1,5}$/.test(retryAfter)) {
    error.headers.set("retry-after", retryAfter);
  }
  return error;
}

export async function relayEngagement(
  request: Request,
  route: EngagementRoute,
): Promise<Response> {
  const mutation = request.method !== "GET" && request.method !== "HEAD";
  if (mutation && !sameOriginMutation(request)) return safeError(403);

  try {
    const actor = readRequestSession(request);
    if (route.auth === "required" && !actor) return safeError(401);
    if (
      route.readershipCounts &&
      actor &&
      !(await readershipCountsAllowed(actor))
    ) {
      const limited = safeError(429, null, route.operation);
      limited.headers.set("retry-after", String(readershipRatePeriod));
      return limited;
    }

    const url = new URL(request.url);
    const query = new URLSearchParams();
    for (const name of route.query ?? []) {
      const value = url.searchParams.get(name);
      if (value !== null) query.set(name, value);
    }

    if (route.readership && isbot(request.headers.get("user-agent") ?? "")) {
      const headers = { "cache-control": "no-store" };
      return route.readership === "view"
        ? new Response(null, { status: 204, headers })
        : Response.json({ read: false }, { headers });
    }

    let visitorId = route.readership ? readVisitorCookie(request) : null;
    const issueVisitor =
      route.readership === "view" && !actor && visitorId === null;
    if (route.readership) {
      const limit = await readershipLimit(request, issueVisitor);
      if (limit === "write") {
        const limited = safeError(429, null, route.operation);
        limited.headers.set("retry-after", String(readershipRatePeriod));
        return limited;
      }
      if (limit === "new-visitor") {
        return new Response(null, {
          status: 204,
          headers: { "cache-control": "no-store" },
        });
      }
    }
    if (issueVisitor) visitorId = randomUUID();
    const headers = new Headers();
    let body: string | undefined;
    if (mutation && route.forwardBody) {
      const text = await request.text();
      if (text.length > maxBody) return safeError(413, null, route.operation);
      try {
        body = JSON.stringify(stripIdentity(JSON.parse(text)));
      } catch {
        return safeError(400, null, route.operation);
      }
      headers.set("content-type", "application/json");
    }

    const response = await quarkusFetch(
      route.backendPath + (query.size ? "?" + query : ""),
      {
        method: request.method,
        headers,
        authenticateService: true,
        ...(actor ? { authorId: actor } : {}),
        ...(visitorId ? { visitorId } : {}),
        ...(body === undefined ? {} : { body }),
      },
    );
    if (!response.ok) {
      const error = failure(response, route.operation);
      if (route.readership === "read" && response.status === 422) {
        const reason = (await response.json().catch(() => null))?.reason;
        if (["token", "expired", "time", "scroll"].includes(reason)) {
          return Response.json({ ...(await error.json()), reason }, error);
        }
      }
      return error;
    }

    const out = new Headers({
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    });
    for (const name of ["content-type", "x-correlation-id"]) {
      const value = response.headers.get(name);
      if (value !== null) out.set(name, value);
    }
    if (issueVisitor && visitorId) {
      out.append("set-cookie", visitorCookieHeader(visitorId, request));
    } else if (route.readership && actor && visitorId) {
      // The backend has just merged this browser's guest history into the account.
      out.append("set-cookie", clearedVisitorCookieHeader(request));
    }
    return new Response(response.body, {
      status: response.status,
      headers: out,
    });
  } catch {
    return safeError(502, null, route.operation);
  }
}

type RouteConfig<P extends Record<string, string>> = Omit<
  EngagementRoute,
  "backendPath"
> & { path: (params: P) => string };

/**
 * Builds a Next.js route handler: validates every path id as a UUID (anything else is `404`
 * before any forwarding), then relays through {@link relayEngagement}.
 */
export function routeHandler<P extends Record<string, string>>({
  path,
  ...route
}: RouteConfig<P>) {
  return async (
    request: Request,
    context?: { params: Promise<P> },
  ): Promise<Response> => {
    // Routes without path ids receive no context in tests; Next always supplies one.
    const params = pathUuids((await context?.params) ?? ({} as P));
    if (!params) return safeError(404);
    return relayEngagement(request, { ...route, backendPath: path(params) });
  };
}
