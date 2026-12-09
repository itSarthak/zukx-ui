import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as engagementRoute from "@/app/api/posts/[postId]/engagement/route";
import * as likeRoute from "@/app/api/posts/[postId]/like/route";
import { authorFixture, ownerCookie } from "../fixtures/author-publishing";

const origin = "http://localhost:3000";
const postId = "4d7c386b-809c-440b-b3e4-b45b793d50ae";
const params = { params: Promise.resolve({ postId }) };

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

function write(method: string, headers: Record<string, string> = {}) {
  return new Request(origin + "/api/posts/" + postId + "/like", {
    method,
    headers: { origin, cookie: ownerCookie(), ...headers },
  });
}

it("exposes engagement as GET only and like as PUT and DELETE only", () => {
  expect(
    Object.keys(engagementRoute).filter((k) => /^[A-Z]+$/.test(k)),
  ).toEqual(["GET"]);
  expect(
    Object.keys(likeRoute)
      .filter((k) => /^[A-Z]+$/.test(k))
      .sort(),
  ).toEqual(["DELETE", "PUT"]);
});

it("relays like and unlike for the session account with no-store", async () => {
  const send = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ liked: true, likeCount: 4 }))
    .mockResolvedValueOnce(Response.json({ liked: false, likeCount: 3 }));
  vi.stubGlobal("fetch", send);

  const liked = await likeRoute.PUT(write("PUT"), params);
  const unliked = await likeRoute.DELETE(write("DELETE"), params);

  expect(await liked.json()).toEqual({ liked: true, likeCount: 4 });
  expect(await unliked.json()).toEqual({ liked: false, likeCount: 3 });
  expect(liked.headers.get("cache-control")).toBe("no-store");
  expect(
    send.mock.calls.map(([url, init]) => [String(url), init.method]),
  ).toEqual([
    ["http://localhost:8080/api/v1/posts/" + postId + "/like", "PUT"],
    ["http://localhost:8080/api/v1/posts/" + postId + "/like", "DELETE"],
  ]);
  const token = new Headers(send.mock.calls[0][1].headers)
    .get("authorization")!
    .split(".")[1];
  expect(JSON.parse(Buffer.from(token, "base64url").toString()).sub).toBe(
    authorFixture.id,
  );
});

it("requires a session and same-origin requests to like", async () => {
  const send = vi.fn();
  vi.stubGlobal("fetch", send);
  const guest = await likeRoute.PUT(
    new Request(origin + "/api/posts/" + postId + "/like", {
      method: "PUT",
      headers: { origin },
    }),
    params,
  );
  expect(guest.status).toBe(401);
  const crossSite = await likeRoute.PUT(
    write("PUT", { origin: "https://evil.example" }),
    params,
  );
  expect(crossSite.status).toBe(403);
  expect(send).not.toHaveBeenCalled();
});

it("serves the engagement read to guests without viewer state", async () => {
  const send = vi
    .fn()
    .mockResolvedValue(
      Response.json({ likeCount: 2, commentCount: 1, viewer: null }),
    );
  vi.stubGlobal("fetch", send);
  const response = await engagementRoute.GET(
    new Request(origin + "/api/posts/" + postId + "/engagement"),
    params,
  );
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect((await response.json()).viewer).toBeNull();
});

it("answers 404 for a malformed post id before contacting the backend", async () => {
  const send = vi.fn();
  vi.stubGlobal("fetch", send);
  const response = await likeRoute.PUT(write("PUT"), {
    params: Promise.resolve({ postId: "../me" }),
  });
  expect(response.status).toBe(404);
  expect(send).not.toHaveBeenCalled();
});

it("passes backend 404 and 429 through safely", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(Response.json({}, { status: 404 }))
      .mockResolvedValueOnce(
        Response.json({}, { status: 429, headers: { "retry-after": "12" } }),
      ),
  );
  expect((await likeRoute.PUT(write("PUT"), params)).status).toBe(404);
  const limited = await likeRoute.PUT(write("PUT"), params);
  expect(limited.status).toBe(429);
  expect(limited.headers.get("retry-after")).toBe("12");
});
