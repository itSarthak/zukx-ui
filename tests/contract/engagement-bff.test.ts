import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  pathUuids,
  relayEngagement,
  type EngagementRoute,
} from "@/features/engagement/api/bff";
import { verifyToken, signingKey } from "@/shared/server/signed-token";
import { authorFixture, ownerCookie } from "../fixtures/author-publishing";

const origin = "http://localhost:3000";
const forged = "0f8fad5b-d9cb-469f-a165-70867728950e";
const postId = "4d7c386b-809c-440b-b3e4-b45b793d50ae";

const like: EngagementRoute = {
  operation: "engagement_like",
  backendPath: "/api/v1/posts/" + postId + "/like",
  auth: "required",
};

beforeEach(() => {
  vi.stubEnv("ZUKX_APP_ORIGIN", origin);
  vi.stubEnv("ZUKX_QUARKUS_URL", "http://localhost:8080");
  vi.stubEnv(
    "ZUKX_SERVICE_SIGNING_SECRET",
    "integration-only-service-signing-key",
  );
  vi.stubEnv("ZUKX_SESSION_SECRET", "integration-only-browser-session-key");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function mutation(path: string, init: RequestInit = {}): Request {
  return new Request(origin + path, {
    method: "PUT",
    ...init,
    headers: {
      origin,
      cookie: ownerCookie(),
      "content-type": "application/json",
      ...(init.headers as Record<string, string> | undefined),
    },
  });
}

function assertionOf(call: unknown[]): Record<string, unknown> {
  const headers = new Headers((call[1] as RequestInit).headers);
  const token = headers.get("authorization")!.replace("Bearer ", "");
  return verifyToken(
    token,
    signingKey("ZUKX_SERVICE_SIGNING_SECRET"),
  ) as Record<string, unknown>;
}

it("uses the session account and ignores caller-supplied actor and recipient ids", async () => {
  const send = vi
    .fn()
    .mockResolvedValue(Response.json({ liked: true, likeCount: 1 }));
  vi.stubGlobal("fetch", send);

  const response = await relayEngagement(
    mutation(
      "/api/posts/" +
        postId +
        "/like?authorId=" +
        forged +
        "&recipientId=" +
        forged,
      {
        body: JSON.stringify({
          authorId: forged,
          recipientId: forged,
          actorId: forged,
          userId: forged,
          body: "kept",
        }),
      },
    ),
    { ...like, forwardBody: true },
  );

  expect(response.status).toBe(200);
  expect(assertionOf(send.mock.calls[0]).sub).toBe(authorFixture.id);
  const target = String(send.mock.calls[0][0]);
  expect(target).toContain("/api/v1/posts/" + postId + "/like");
  expect(target).not.toContain(forged);
  const forwarded = JSON.parse(
    await new Response(send.mock.calls[0][1].body).text(),
  );
  expect(forwarded).toEqual({ body: "kept" });
});

it("rejects a mutation without a same-origin request with 403", async () => {
  const send = vi.fn();
  vi.stubGlobal("fetch", send);
  const crossSite = await relayEngagement(
    mutation("/api/posts/" + postId + "/like", {
      headers: { origin: "https://evil.example" },
    }),
    like,
  );
  expect(crossSite.status).toBe(403);
  const missing = new Request(origin + "/api/posts/" + postId + "/like", {
    method: "PUT",
    headers: { cookie: ownerCookie() },
  });
  expect((await relayEngagement(missing, like)).status).toBe(403);
  expect(send).not.toHaveBeenCalled();
});

it("answers 401 when a required route has no session and never calls the backend", async () => {
  const send = vi.fn();
  vi.stubGlobal("fetch", send);
  const response = await relayEngagement(
    new Request(origin + "/api/posts/" + postId + "/like", {
      method: "PUT",
      headers: { origin },
    }),
    like,
  );
  expect(response.status).toBe(401);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(send).not.toHaveBeenCalled();
});

it("lets optional routes serve guests with a subject-less service assertion", async () => {
  const send = vi
    .fn()
    .mockResolvedValue(
      Response.json({ likeCount: 2, commentCount: 1, viewer: null }),
    );
  vi.stubGlobal("fetch", send);
  const response = await relayEngagement(
    new Request(origin + "/api/posts/" + postId + "/engagement"),
    {
      operation: "engagement_read",
      backendPath: "/api/v1/posts/" + postId + "/engagement",
      auth: "optional",
    },
  );
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ viewer: null });
  expect(assertionOf(send.mock.calls[0]).sub).toBeUndefined();
});

it("marks every relayed response no-store, including successes and failures", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(Response.json({ liked: true, likeCount: 1 }))
      .mockResolvedValueOnce(
        Response.json(
          { code: "NOT_FOUND" },
          { status: 404, headers: { "x-correlation-id": forged } },
        ),
      )
      .mockResolvedValueOnce(
        Response.json(
          { code: "RATE_LIMITED" },
          { status: 429, headers: { "retry-after": "30" } },
        ),
      ),
  );
  const ok = await relayEngagement(
    mutation("/api/posts/" + postId + "/like"),
    like,
  );
  const missing = await relayEngagement(
    mutation("/api/posts/" + postId + "/like"),
    like,
  );
  const limited = await relayEngagement(
    mutation("/api/posts/" + postId + "/like"),
    like,
  );
  for (const response of [ok, missing, limited]) {
    expect(response.headers.get("cache-control")).toBe("no-store");
  }
  expect(missing.status).toBe(404);
  expect(missing.headers.get("x-correlation-id")).toBe(forged);
  expect(limited.status).toBe(429);
  expect(limited.headers.get("retry-after")).toBe("30");
});

it("forwards only allow-listed query parameters", async () => {
  const send = vi.fn().mockResolvedValue(Response.json({ items: [] }));
  vi.stubGlobal("fetch", send);
  await relayEngagement(
    new Request(
      origin +
        "/api/posts/" +
        postId +
        "/comments?cursor=abc&limit=10&parentId=" +
        postId +
        "&authorId=" +
        forged +
        "&other=1",
    ),
    {
      operation: "engagement_comments",
      backendPath: "/api/v1/posts/" + postId + "/comments",
      auth: "optional",
      query: ["cursor", "limit", "parentId"],
    },
  );
  const url = new URL(String(send.mock.calls[0][0]));
  expect([...url.searchParams.keys()].sort()).toEqual([
    "cursor",
    "limit",
    "parentId",
  ]);
});

it("validates path ids as lowercase UUIDs before any forwarding", () => {
  expect(pathUuids({ postId })).toEqual({ postId });
  expect(pathUuids({ postId: "not-a-uuid" })).toBeNull();
  expect(pathUuids({ postId: postId.toUpperCase() })).toBeNull();
  expect(pathUuids({ postId: postId + "/../me" })).toBeNull();
});

it("answers a gateway error without leaking backend details when the backend is unreachable", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("secret host")));
  const response = await relayEngagement(
    mutation("/api/posts/" + postId + "/like"),
    like,
  );
  expect(response.status).toBe(502);
  expect(JSON.stringify(await response.json())).not.toContain("secret host");
});
