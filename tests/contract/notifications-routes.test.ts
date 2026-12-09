import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as list from "@/app/api/me/notifications/route";
import * as unread from "@/app/api/me/notifications/unread-count/route";
import * as readAll from "@/app/api/me/notifications/read-all/route";
import * as read from "@/app/api/me/notifications/[id]/read/route";
import { authorFixture, ownerCookie } from "../fixtures/author-publishing";

const origin = "http://localhost:3000";
const id = "7c9a0a2e-6f0a-4b9e-b8b7-8f0f5a4c8d11";
const forged = "0f8fad5b-d9cb-469f-a165-70867728950e";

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

const signed = (path: string, method = "GET", body?: unknown) =>
  new Request(origin + path, {
    method,
    headers: {
      origin,
      cookie: ownerCookie(),
      "content-type": "application/json",
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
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
  expect(verbs(unread)).toEqual(["GET"]);
  expect(verbs(readAll)).toEqual(["POST"]);
  expect(verbs(read)).toEqual(["PUT"]);
});

it("lists the session account's notifications with only allow-listed parameters", async () => {
  const send = vi.fn().mockResolvedValue(Response.json({ items: [] }));
  vi.stubGlobal("fetch", send);
  const response = await list.GET(
    signed(
      "/api/me/notifications?unread=true&cursor=c&limit=5&recipientId=" +
        forged +
        "&authorId=" +
        forged,
    ),
  );
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  const url = new URL(String(send.mock.calls[0][0]));
  expect(url.pathname).toBe("/api/v1/me/notifications");
  expect([...url.searchParams.keys()].sort()).toEqual([
    "cursor",
    "limit",
    "unread",
  ]);
  expect(subject(send.mock.calls[0])).toBe(authorFixture.id);
});

it("requires a session on every route", async () => {
  const send = vi.fn();
  vi.stubGlobal("fetch", send);
  const guest = (path: string, method = "GET") =>
    new Request(origin + path, { method, headers: { origin } });
  expect((await list.GET(guest("/api/me/notifications"))).status).toBe(401);
  expect(
    (await unread.GET(guest("/api/me/notifications/unread-count"))).status,
  ).toBe(401);
  expect(
    (await readAll.POST(guest("/api/me/notifications/read-all", "POST")))
      .status,
  ).toBe(401);
  expect(
    (
      await read.PUT(guest(`/api/me/notifications/${id}/read`, "PUT"), {
        params: Promise.resolve({ id }),
      })
    ).status,
  ).toBe(401);
  expect(send).not.toHaveBeenCalled();
});

it("relays unread-count, read, and read-all to the matching backend paths", async () => {
  const send = vi
    .fn()
    .mockImplementation(() => Promise.resolve(Response.json({})));
  vi.stubGlobal("fetch", send);
  await unread.GET(signed("/api/me/notifications/unread-count"));
  await read.PUT(signed(`/api/me/notifications/${id}/read`, "PUT"), {
    params: Promise.resolve({ id }),
  });
  await readAll.POST(
    signed("/api/me/notifications/read-all", "POST", {
      through: "boundary.token",
      recipientId: forged,
      sub: forged,
    }),
  );
  expect(
    send.mock.calls.map(([url, init]) => [
      new URL(String(url)).pathname,
      init.method,
    ]),
  ).toEqual([
    ["/api/v1/me/notifications/unread-count", "GET"],
    ["/api/v1/me/notifications/" + id + "/read", "PUT"],
    ["/api/v1/me/notifications/read-all", "POST"],
  ]);
  expect(
    JSON.parse(await new Response(send.mock.calls[2][1].body).text()),
  ).toEqual({
    through: "boundary.token",
  });
  for (const call of send.mock.calls)
    expect(subject(call)).toBe(authorFixture.id);
});

it("rejects cross-site writes and malformed ids before contacting the backend", async () => {
  const send = vi.fn();
  vi.stubGlobal("fetch", send);
  const crossSite = signed("/api/me/notifications/read-all", "POST", {
    through: "x",
  });
  crossSite.headers.set("origin", "https://evil.example");
  expect((await readAll.POST(crossSite)).status).toBe(403);
  expect(
    (
      await read.PUT(signed("/api/me/notifications/x/read", "PUT"), {
        params: Promise.resolve({ id: "../../me" }),
      })
    ).status,
  ).toBe(404);
  expect(send).not.toHaveBeenCalled();
});

it("passes a rejected boundary through as a safe 422", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(Response.json({ code: "x" }, { status: 422 })),
  );
  const response = await readAll.POST(
    signed("/api/me/notifications/read-all", "POST", { through: "stale" }),
  );
  expect(response.status).toBe(422);
  expect(response.headers.get("cache-control")).toBe("no-store");
});
