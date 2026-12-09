import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as list from "@/app/api/me/bookmarks/route";
import * as item from "@/app/api/me/bookmarks/[postId]/route";
import { authorFixture, ownerCookie } from "../fixtures/author-publishing";

const origin = "http://localhost:3000";
const postId = "4d7c386b-809c-440b-b3e4-b45b793d50ae";
const forged = "0f8fad5b-d9cb-469f-a165-70867728950e";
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

const verbs = (module: object) =>
  Object.keys(module)
    .filter((key) => /^[A-Z]+$/.test(key))
    .sort();

const signed = (path: string, method = "GET") =>
  new Request(origin + path, {
    method,
    headers: { origin, cookie: ownerCookie() },
  });

const subject = (call: unknown[]) =>
  JSON.parse(
    Buffer.from(
      new Headers((call[1] as RequestInit).headers)
        .get("authorization")!
        .split(".")[1],
      "base64url",
    ).toString(),
  ).sub;

it("exposes exactly the contract's methods", () => {
  expect(verbs(list)).toEqual(["GET"]);
  expect(verbs(item)).toEqual(["DELETE", "PUT"]);
});

it("lists only the session account's bookmarks and drops caller identity and unknown parameters", async () => {
  const send = vi.fn().mockResolvedValue(Response.json({ items: [] }));
  vi.stubGlobal("fetch", send);
  const response = await list.GET(
    signed(
      "/api/me/bookmarks?filter=available&cursor=c&limit=5&authorId=" +
        forged +
        "&accountId=" +
        forged,
    ),
  );
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  const url = new URL(String(send.mock.calls[0][0]));
  expect(url.pathname).toBe("/api/v1/me/bookmarks");
  expect([...url.searchParams.keys()].sort()).toEqual([
    "cursor",
    "filter",
    "limit",
  ]);
  expect(subject(send.mock.calls[0])).toBe(authorFixture.id);
});

it("saves and removes through the matching backend path for the session account", async () => {
  const send = vi
    .fn()
    .mockImplementation(() =>
      Promise.resolve(Response.json({ bookmarked: true })),
    );
  vi.stubGlobal("fetch", send);
  expect(
    (await item.PUT(signed("/api/me/bookmarks/" + postId, "PUT"), params))
      .status,
  ).toBe(200);
  expect(
    (await item.DELETE(signed("/api/me/bookmarks/" + postId, "DELETE"), params))
      .status,
  ).toBe(200);
  expect(
    send.mock.calls.map(([url, init]) => [
      new URL(String(url)).pathname,
      init.method,
    ]),
  ).toEqual([
    ["/api/v1/me/bookmarks/" + postId, "PUT"],
    ["/api/v1/me/bookmarks/" + postId, "DELETE"],
  ]);
  for (const call of send.mock.calls)
    expect(subject(call)).toBe(authorFixture.id);
});

it("requires a session for every route", async () => {
  const send = vi.fn();
  vi.stubGlobal("fetch", send);
  const guest = (method: string) =>
    new Request(origin + "/api/me/bookmarks/" + postId, {
      method,
      headers: { origin },
    });
  expect((await list.GET(guest("GET"))).status).toBe(401);
  expect((await item.PUT(guest("PUT"), params)).status).toBe(401);
  expect((await item.DELETE(guest("DELETE"), params)).status).toBe(401);
  expect(send).not.toHaveBeenCalled();
});

it("rejects cross-site writes and malformed ids before contacting the backend", async () => {
  const send = vi.fn();
  vi.stubGlobal("fetch", send);
  const crossSite = signed("/api/me/bookmarks/" + postId, "PUT");
  crossSite.headers.set("origin", "https://evil.example");
  expect((await item.PUT(crossSite, params)).status).toBe(403);
  expect(
    (
      await item.PUT(signed("/api/me/bookmarks/x", "PUT"), {
        params: Promise.resolve({ postId: "../me" }),
      })
    ).status,
  ).toBe(404);
  expect(send).not.toHaveBeenCalled();
});

it("keeps a missing article a safe 404 with no-store", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(Response.json({ code: "x" }, { status: 404 })),
  );
  const response = await item.PUT(
    signed("/api/me/bookmarks/" + postId, "PUT"),
    params,
  );
  expect(response.status).toBe(404);
  expect(response.headers.get("cache-control")).toBe("no-store");
});
