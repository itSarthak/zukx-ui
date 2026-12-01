import { readRequestSession } from "@/features/auth/session";
import {
  quarkusFetch,
  relayResponse,
  safeError,
} from "@/shared/server/quarkus";
import { sameOriginMutation } from "@/shared/server/request-guard";
import { uuid } from "@/shared/server/signed-token";

export const dynamic = "force-dynamic";

const routes: Record<string, readonly string[]> = {
  "": ["GET"],
  onboarding: ["PATCH"],
  "onboarding/sample-complete": ["POST"],
  handle: ["GET", "POST"],
  profile: ["PATCH"],
  visibility: ["PATCH"],
  posts: ["GET", "POST"],
  "posts/:id": ["GET", "DELETE"],
  "posts/:id/draft": ["PATCH", "PUT"],
  "posts/:id/publication": ["GET", "PUT", "DELETE"],
  "posts/:id/slug": ["PATCH"],
  "posts/:id/archive": ["POST"],
  "posts/:id/restore": ["POST"],
  "posts/:id/featured-position": ["PUT"],
  "wall-preview": ["GET"],
  assets: ["POST"],
};

async function ownerRoute(
  request: Request,
  { params }: { params: Promise<{ path?: string[] }> },
): Promise<Response> {
  const { path = [] } = await params;
  if (path.some((part) => !/^[a-z0-9-]+$/.test(part))) return safeError(404);
  const shape = path
    .map((part, index) => (index === 1 && uuid.test(part) ? ":id" : part))
    .join("/");
  if (!Object.hasOwn(routes, shape)) return safeError(404);
  if (!routes[shape].includes(request.method)) return safeError(405);

  const mutation = request.method !== "GET";
  if (mutation && !sameOriginMutation(request)) return safeError(403);
  const operation =
    "owner_" + request.method.toLowerCase() + "_" + (path[0] ?? "profile");
  try {
    const authorId = readRequestSession(request);
    if (!authorId) return safeError(401);

    const headers = new Headers();
    for (const header of ["content-type", "if-match"]) {
      const value = request.headers.get(header);
      if (value !== null) headers.set(header, value);
    }
    const suffix = path.length ? "/" + path.join("/") : "";
    const response = await quarkusFetch(
      "/api/v1/me" + suffix + new URL(request.url).search,
      {
        method: request.method,
        headers,
        authorId,
        ...(mutation && request.body
          ? { body: request.body, duplex: "half" }
          : {}),
      },
    );
    return relayResponse(response, operation);
  } catch {
    return safeError(502, null, operation);
  }
}

export {
  ownerRoute as GET,
  ownerRoute as PATCH,
  ownerRoute as POST,
  ownerRoute as PUT,
  ownerRoute as DELETE,
};
