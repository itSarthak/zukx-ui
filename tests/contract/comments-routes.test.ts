import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as list from "@/app/api/posts/[postId]/comments/route";
import * as item from "@/app/api/posts/[postId]/comments/[id]/route";
import * as like from "@/app/api/posts/[postId]/comments/[id]/like/route";
import * as context from "@/app/api/posts/[postId]/comments/[id]/context/route";
import { authorFixture, ownerCookie } from "../fixtures/author-publishing";

const origin = "http://localhost:3000";
const postId = "4d7c386b-809c-440b-b3e4-b45b793d50ae";
const id = "7c9a0a2e-6f0a-4b9e-b8b7-8f0f5a4c8d11";
const forged = "0f8fad5b-d9cb-469f-a165-70867728950e";
const both = { params: Promise.resolve({ postId, id }) };
const post = { params: Promise.resolve({ postId }) };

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

const verbs = (module: object) =>
  Object.keys(module)
    .filter((key) => /^[A-Z]+$/.test(key))
    .sort();

function write(path: string, method: string, body?: unknown) {
  return new Request(origin + path, {
    method,
    headers: {
      origin,
      cookie: ownerCookie(),
      "content-type": "application/json",
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

it("exposes exactly the contract's methods on each route", () => {
  expect(verbs(list)).toEqual(["GET", "POST"]);
  expect(verbs(item)).toEqual(["DELETE"]);
  expect(verbs(like)).toEqual(["DELETE", "PUT"]);
  expect(verbs(context)).toEqual(["GET"]);
});

it("lets guests list comments with only allow-listed query parameters", async () => {
  const send = vi.fn().mockResolvedValue(Response.json({ items: [] }));
  vi.stubGlobal("fetch", send);
  const response = await list.GET(
    new Request(
      origin +
        "/api/posts/" +
        postId +
        "/comments?cursor=c&limit=10&parentId=" +
        id +
        "&authorId=" +
        forged,
    ),
    post,
  );
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  const url = new URL(String(send.mock.calls[0][0]));
  expect(url.pathname).toBe("/api/v1/posts/" + postId + "/comments");
  expect([...url.searchParams.keys()].sort()).toEqual([
    "cursor",
    "limit",
    "parentId",
  ]);
  const token = new Headers(send.mock.calls[0][1].headers)
    .get("authorization")!
    .split(".")[1];
  expect(
    JSON.parse(Buffer.from(token, "base64url").toString()).sub,
  ).toBeUndefined();
});

it("creates a comment for the session account and strips caller identity fields", async () => {
  const send = vi
    .fn()
    .mockResolvedValue(Response.json({ id }, { status: 201 }));
  vi.stubGlobal("fetch", send);
  const response = await list.POST(
    write("/api/posts/" + postId + "/comments", "POST", {
      id,
      body: "Hello",
      authorId: forged,
      recipientId: forged,
    }),
    post,
  );
  expect(response.status).toBe(201);
  const forwarded = JSON.parse(
    await new Response(send.mock.calls[0][1].body).text(),
  );
  expect(forwarded).toEqual({ id, body: "Hello" });
  const claims = JSON.parse(
    Buffer.from(
      new Headers(send.mock.calls[0][1].headers)
        .get("authorization")!
        .split(".")[1],
      "base64url",
    ).toString(),
  );
  expect(claims.sub).toBe(authorFixture.id);
});

it("requires a session and same-origin requests for every write", async () => {
  const send = vi.fn();
  vi.stubGlobal("fetch", send);
  const guest = new Request(origin + "/api/posts/" + postId + "/comments", {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({ id, body: "x" }),
  });
  expect((await list.POST(guest, post)).status).toBe(401);
  const crossSite = write("/api/posts/" + postId + "/comments/" + id, "DELETE");
  crossSite.headers.set("origin", "https://evil.example");
  expect((await item.DELETE(crossSite, both)).status).toBe(403);
  expect(send).not.toHaveBeenCalled();
});

it("relays delete, like, unlike, and context to the matching backend paths", async () => {
  const send = vi
    .fn()
    .mockImplementation(() => Promise.resolve(Response.json({})));
  vi.stubGlobal("fetch", send);
  const base = "/api/posts/" + postId + "/comments/" + id;
  await item.DELETE(write(base, "DELETE"), both);
  await like.PUT(write(base + "/like", "PUT"), both);
  await like.DELETE(write(base + "/like", "DELETE"), both);
  await context.GET(new Request(origin + base + "/context"), both);
  expect(
    send.mock.calls.map(([url, init]) => [
      new URL(String(url)).pathname,
      init.method,
    ]),
  ).toEqual([
    ["/api/v1/posts/" + postId + "/comments/" + id, "DELETE"],
    ["/api/v1/posts/" + postId + "/comments/" + id + "/like", "PUT"],
    ["/api/v1/posts/" + postId + "/comments/" + id + "/like", "DELETE"],
    ["/api/v1/posts/" + postId + "/comments/" + id + "/context", "GET"],
  ]);
});

it("rejects malformed ids with 404 before contacting the backend", async () => {
  const send = vi.fn();
  vi.stubGlobal("fetch", send);
  const bad = { params: Promise.resolve({ postId, id: "../../me" }) };
  expect(
    (await item.DELETE(write("/api/posts/x/comments/y", "DELETE"), bad)).status,
  ).toBe(404);
  expect(send).not.toHaveBeenCalled();
});

it("keeps backend validation and conflict statuses safe", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(Response.json({ code: "x" }, { status: 409 }))
      .mockResolvedValueOnce(Response.json({ code: "x" }, { status: 422 })),
  );
  const first = await list.POST(
    write("/api/posts/" + postId + "/comments", "POST", { id, body: "a" }),
    post,
  );
  expect(first.status).toBe(409);
  expect((await first.json()).code).toBe("CONFLICT");
  const second = await list.POST(
    write("/api/posts/" + postId + "/comments", "POST", { id, body: "" }),
    post,
  );
  expect(second.status).toBe(422);
});
