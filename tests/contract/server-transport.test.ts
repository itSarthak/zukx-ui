import { createHmac } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET, PATCH } from "@/app/api/me/[[...path]]/route";
import { quarkusFetch } from "@/shared/server/quarkus";
import { sameOriginMutation } from "@/shared/server/request-guard";
import { authorFixture, ownerCookie } from "../fixtures/author-publishing";

const authorId = authorFixture.id;
const origin = "http://localhost:3000";
const key = "integration-only-service-signing-key";

beforeEach(() => {
  vi.stubEnv("ZUKX_APP_ORIGIN", origin);
  vi.stubEnv("ZUKX_QUARKUS_URL", "http://localhost:8080");
  vi.stubEnv("ZUKX_SERVICE_SIGNING_SECRET", key);
  vi.stubEnv("ZUKX_SESSION_SECRET", "integration-only-browser-session-key");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("requires the configured origin for mutations", () => {
  expect(sameOriginMutation(new Request(origin, { method: "PATCH" }))).toBe(
    false,
  );
  expect(
    sameOriginMutation(
      new Request(origin, {
        method: "PATCH",
        headers: { origin: "https://elsewhere.example" },
      }),
    ),
  ).toBe(false);
  expect(
    sameOriginMutation(
      new Request(origin, { method: "PATCH", headers: { origin } }),
    ),
  ).toBe(true);
});

it("sends an expiring signed owner assertion only to the configured backend", async () => {
  const send = vi.fn().mockResolvedValue(new Response("{}"));
  vi.stubGlobal("fetch", send);

  await quarkusFetch("/api/v1/me/posts", { authorId });

  const [url, options] = send.mock.calls[0];
  expect(url.toString()).toBe("http://localhost:8080/api/v1/me/posts");
  expect(options.cache).toBe("no-store");
  expect(options.redirect).toBe("manual");
  const token = new Headers(options.headers).get("authorization")!.slice(7);
  const [header, payload, signature] = token.split(".");
  expect(signature).toBe(
    createHmac("sha256", key)
      .update(header + "." + payload)
      .digest("base64url"),
  );
  expect(
    JSON.parse(Buffer.from(payload, "base64url").toString()),
  ).toMatchObject({
    iss: "zukx-frontend",
    aud: "zukx-backend",
    sub: authorId,
    exp: expect.any(Number),
  });
});

it("blocks unknown routes and unauthorized owner reads without forwarding the request", async () => {
  const send = vi.fn();
  vi.stubGlobal("fetch", send);
  const request = new Request(origin + "/api/me");
  expect(
    (await GET(request, { params: Promise.resolve({ path: ["internal"] }) }))
      .status,
  ).toBe(404);
  const unauthorized = await GET(request, {
    params: Promise.resolve({ path: ["posts"] }),
  });
  expect(unauthorized.status).toBe(401);
  expect(unauthorized.headers.get("cache-control")).toBe("no-store");
  expect(send).not.toHaveBeenCalled();
});

it("maps remote errors safely and drops client identity headers", async () => {
  const send = vi.fn().mockResolvedValue(
    Response.json(
      {
        code: "VALIDATION_FAILED",
        message: "raw credential",
        nested: { token: "raw token" },
      },
      { status: 422, headers: { "set-cookie": "internal=bad" } },
    ),
  );
  vi.stubGlobal("fetch", send);
  const request = new Request(origin + "/api/me/profile", {
    method: "PATCH",
    headers: {
      origin,
      "content-type": "application/json",
      cookie: ownerCookie(),
      "x-author-id": "spoofed",
    },
    body: JSON.stringify({ bio: "hello" }),
  });

  const response = await PATCH(request, {
    params: Promise.resolve({ path: ["profile"] }),
  });
  expect(response.status).toBe(422);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(response.headers.has("set-cookie")).toBe(false);
  expect(await response.json()).toEqual({
    message: "Check the submitted values and try again.",
    code: "VALIDATION_FAILED",
    correlationId: expect.any(String),
  });
  expect(new Headers(send.mock.calls[0][1].headers).has("x-author-id")).toBe(
    false,
  );
});

it("logs server-rendered read failures using only safe diagnostic fields", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const correlationId = "14e15aff-1772-4e16-8488-cc0eb340dd8a";
  const send = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json(
        { details: { token: "raw token" } },
        {
          status: 403,
          headers: { "x-correlation-id": correlationId },
        },
      ),
    )
    .mockRejectedValueOnce(new Error("raw credential"));
  vi.stubGlobal("fetch", send);
  try {
    const { quarkusRead } = await import("@/shared/server/quarkus");
    await expect(
      quarkusRead("/api/v1/me", authorId, "current_author"),
    ).resolves.toEqual({ status: 403, data: null });
    await expect(
      quarkusRead("/api/v1/me/posts", authorId, "posts_list"),
    ).resolves.toEqual({ status: 502, data: null });
    expect(warn.mock.calls).toEqual([
      [
        "application_request_failed",
        { operation: "current_author", code: "FORBIDDEN", correlationId },
      ],
      [
        "application_request_failed",
        {
          operation: "posts_list",
          code: "BACKEND_UNAVAILABLE",
          correlationId: expect.stringMatching(/^[\da-f-]{36}$/),
        },
      ],
    ]);
  } finally {
    warn.mockRestore();
  }
});
