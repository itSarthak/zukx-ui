import { randomUUID } from "node:crypto";
import { signToken, signingKey, uuid } from "@/shared/server/signed-token";

type BackendRequest = RequestInit & {
  authorId?: string;
  /** Anonymous visitor id from the first-party cookie; signed into the assertion as `vid`. */
  visitorId?: string;
  /** The visitor id was minted just now because the browser sent no cookie. */
  visitorNew?: boolean;
  /** Same-day keyed hash used to recognise a browser that keeps no cookie. */
  fingerprint?: string;
  authenticateService?: boolean;
  duplex?: "half";
};

export function quarkusFetch(
  path: string,
  options: BackendRequest = {},
): Promise<Response> {
  const base = new URL(process.env.ZUKX_QUARKUS_URL ?? "http://localhost:8080");
  const url = new URL(path, base);
  if (
    url.origin !== base.origin ||
    !url.pathname.startsWith("/api/v1/") ||
    base.username ||
    base.password
  ) {
    throw new Error("Invalid backend target");
  }

  const {
    authorId,
    visitorId,
    visitorNew,
    fingerprint,
    authenticateService = false,
    ...request
  } = options;
  const headers = new Headers(request.headers);
  if (authenticateService || authorId) {
    if (authorId && !uuid.test(authorId))
      throw new Error("Invalid service subject");
    if (visitorId && !uuid.test(visitorId))
      throw new Error("Invalid visitor id");
    const now = Math.floor(Date.now() / 1000);
    const assertion = signToken(
      {
        iss: "zukx-frontend",
        aud: "zukx-backend",
        sub: authorId,
        ...(visitorId ? { vid: visitorId } : {}),
        ...(visitorId && visitorNew ? { vnew: true } : {}),
        ...(visitorId && visitorNew && fingerprint ? { fp: fingerprint } : {}),
        iat: now,
        exp: now + 45,
      },
      signingKey("ZUKX_SERVICE_SIGNING_SECRET"),
    );
    headers.set("authorization", "Bearer " + assertion);
  }

  return fetch(url, {
    ...request,
    headers,
    cache: "no-store",
    redirect: "manual",
  });
}

const errors: Record<number, { code: string; message: string }> = {
  400: { code: "INVALID_REQUEST", message: "The request is invalid." },
  401: { code: "UNAUTHENTICATED", message: "Sign in to continue." },
  403: { code: "FORBIDDEN", message: "The request was blocked." },
  404: { code: "NOT_FOUND", message: "The requested resource was not found." },
  405: { code: "METHOD_NOT_ALLOWED", message: "This action is unavailable." },
  409: {
    code: "CONFLICT",
    message: "The request conflicts with the current state.",
  },
  412: { code: "STALE_REVISION", message: "A newer revision is available." },
  413: { code: "PAYLOAD_TOO_LARGE", message: "The request is too large." },
  415: {
    code: "UNSUPPORTED_MEDIA_TYPE",
    message: "This media type is unsupported.",
  },
  422: {
    code: "VALIDATION_FAILED",
    message: "Check the submitted values and try again.",
  },
  428: {
    code: "REVISION_REQUIRED",
    message: "A current revision is required.",
  },
  429: { code: "RATE_LIMITED", message: "Wait a moment and try again." },
  500: {
    code: "INTERNAL_ERROR",
    message: "The request could not be completed.",
  },
  502: {
    code: "BACKEND_UNAVAILABLE",
    message: "The service is temporarily unavailable.",
  },
  503: {
    code: "BACKEND_UNAVAILABLE",
    message: "The service is temporarily unavailable.",
  },
};

export function safeError(
  status: number,
  backendId?: string | null,
  operation?: string,
): Response {
  const correlationId =
    backendId && uuid.test(backendId) ? backendId : randomUUID();
  const error = errors[status] ?? errors[502];
  if (operation && status >= 400) {
    console.warn("application_request_failed", {
      operation,
      code: error.code,
      correlationId,
    });
  }
  return Response.json(
    { ...error, correlationId },
    {
      status: errors[status] ? status : 502,
      headers: {
        "cache-control": "no-store",
        "x-correlation-id": correlationId,
      },
    },
  );
}

export async function quarkusRead<T>(
  path: string,
  authorId: string,
  operation: "current_author" | "posts_list" | "canvas_load",
): Promise<{ status: number; data: T | null }> {
  let backendId: string | null = null;
  try {
    const response = await quarkusFetch(path, { authorId });
    backendId = response.headers.get("x-correlation-id");
    if (response.ok)
      return { status: response.status, data: (await response.json()) as T };
    safeError(response.status, backendId, operation);
    return { status: response.status, data: null };
  } catch {
    safeError(502, backendId, operation);
    return { status: 502, data: null };
  }
}

const responseHeaders = [
  "content-type",
  "content-length",
  "etag",
  "retry-after",
  "x-correlation-id",
];
export function relayResponse(response: Response, operation: string): Response {
  if (!response.ok)
    return safeError(
      response.status,
      response.headers.get("x-correlation-id"),
      operation,
    );

  const headers = new Headers({
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  for (const name of responseHeaders) {
    const value = response.headers.get(name);
    if (value !== null) headers.set(name, value);
  }
  return new Response(response.body, { status: response.status, headers });
}
