import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as viewRoute from "@/app/api/posts/[postId]/view/route";
import * as progressRoute from "@/app/api/posts/[postId]/read-progress/route";
import * as readershipRoute from "@/app/api/posts/[postId]/readership/route";
import { authorFixture, ownerCookie } from "../fixtures/author-publishing";

const origin = "http://localhost:3000";
const postId = "4d7c386b-809c-440b-b3e4-b45b793d50ae";
const params = { params: Promise.resolve({ postId }) };
const visitor = "0f0c4b3a-6a52-4f0b-9d8e-3d0c9d2f6a11";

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

function post(
  path: string,
  headers: Record<string, string> = {},
  body?: string,
) {
  return new Request(origin + "/api/posts/" + postId + path, {
    method: "POST",
    headers: { origin, ...headers },
    body,
  });
}

function claims(send: ReturnType<typeof vi.fn>) {
  const token = new Headers(send.mock.calls[0][1].headers)
    .get("authorization")!
    .split(".")[1];
  return JSON.parse(Buffer.from(token, "base64url").toString());
}

it("exposes view and progress as POST only, and readership as GET only", () => {
  const methods = (module: object) =>
    Object.keys(module).filter((key) => /^[A-Z]+$/.test(key));
  expect(methods(viewRoute)).toEqual(["POST"]);
  expect(methods(progressRoute)).toEqual(["POST"]);
  expect(methods(readershipRoute)).toEqual(["GET"]);
});

it("gives a first-time guest a long-lived HttpOnly cookie and signs it into the assertion", async () => {
  const send = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", send);

  const response = await viewRoute.POST(post("/view"), params);

  expect(response.status).toBe(204);
  const cookie = response.headers.get("set-cookie")!;
  const issued = /^zukx_vid=([0-9a-f-]{36});/.exec(cookie)![1];
  expect(cookie).toContain("HttpOnly");
  expect(cookie).toContain("SameSite=Lax");
  expect(cookie).toContain("Max-Age=31536000");
  expect(cookie).toContain("Path=/");
  expect(claims(send)).toMatchObject({ vid: issued });
  expect(claims(send).sub).toBeUndefined();
});

const network = {
  "x-forwarded-for": "203.0.113.9, 10.0.0.1",
  "user-agent": "Mozilla/5.0 Test",
};

it("signs a salted same-day fingerprint for a cookie-less guest, never the address", async () => {
  const send = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", send);

  await viewRoute.POST(post("/view", network), params);
  await viewRoute.POST(post("/view", network), params);

  const first = claims(send);
  expect(first.vnew).toBe(true);
  expect(first.fp).toMatch(/^[0-9a-f]{64}$/);
  // Same address and browser on the same day: same fingerprint, whatever id was minted.
  const second = JSON.parse(
    Buffer.from(
      new Headers(send.mock.calls[1][1].headers)
        .get("authorization")!
        .split(".")[1],
      "base64url",
    ).toString(),
  );
  expect(second.fp).toBe(first.fp);
  expect(second.vid).not.toBe(first.vid);
  // The address itself is not in the token or in anything forwarded.
  const token = new Headers(send.mock.calls[0][1].headers).get(
    "authorization",
  )!;
  expect(
    Buffer.from(token.split(".")[1], "base64url").toString(),
  ).not.toContain("203.0.113.9");
});

it("changes the fingerprint with the address, the browser, the day and the secret", async () => {
  const { dailyFingerprint } = await import(
    "@/features/readership/fingerprint"
  );
  const request = (headers: Record<string, string>) =>
    new Request(origin + "/x", { headers });
  const noon = new Date("2026-12-13T12:00:00Z");
  const base = dailyFingerprint(request(network), noon);

  expect(dailyFingerprint(request(network), noon)).toBe(base);
  expect(
    dailyFingerprint(
      request({ ...network, "x-forwarded-for": "203.0.113.10" }),
      noon,
    ),
  ).not.toBe(base);
  expect(
    dailyFingerprint(request({ ...network, "user-agent": "Other/1.0" }), noon),
  ).not.toBe(base);
  expect(
    dailyFingerprint(request(network), new Date("2026-12-14T00:00:01Z")),
  ).not.toBe(base);
  vi.stubEnv(
    "ZUKX_SERVICE_SIGNING_SECRET",
    "a-completely-different-signing-secret!",
  );
  expect(dailyFingerprint(request(network), noon)).not.toBe(base);
});

it("treats one IPv6 network as one visitor however the address is written or rotated", async () => {
  const { dailyFingerprint, networkOf } = await import(
    "@/features/readership/fingerprint"
  );
  const at = (ip: string) =>
    dailyFingerprint(
      new Request(origin + "/x", {
        headers: { "x-forwarded-for": ip, "user-agent": "UA" },
      }),
      new Date("2026-12-13T12:00:00Z"),
    );
  expect(networkOf("2001:db8:1:2:aaaa:bbbb:cccc:dddd")).toBe(
    "2001:0db8:0001:0002",
  );
  expect(networkOf("2001:db8::1")).toBe("2001:0db8:0000:0000");
  expect(networkOf("203.0.113.9")).toBe("203.0.113.9");
  // The device's privacy address changes every day inside its /64; the visitor does not.
  expect(at("2001:db8:1:2:aaaa:bbbb:cccc:dddd")).toBe(
    at("2001:0db8:0001:0002:1111:2222:3333:4444"),
  );
  expect(at("2001:db8:1:3::1")).not.toBe(at("2001:db8:1:2::1"));
});

it("sends no fingerprint when the browser did send a cookie, or when no address is known", async () => {
  const send = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", send);

  await viewRoute.POST(
    post("/view", { ...network, cookie: "zukx_vid=" + visitor }),
    params,
  );
  expect(claims(send).fp).toBeUndefined();
  expect(claims(send).vnew).toBeUndefined();

  send.mockClear();
  await viewRoute.POST(post("/view"), params);
  expect(claims(send).vnew).toBe(true);
  expect(claims(send).fp).toBeUndefined();
});

it("reuses the guest's cookie without issuing a new one", async () => {
  const send = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", send);

  const response = await viewRoute.POST(
    post("/view", { cookie: "zukx_vid=" + visitor }),
    params,
  );

  expect(response.headers.get("set-cookie")).toBeNull();
  expect(claims(send).vid).toBe(visitor);
});

it("ignores a cookie that is not a visitor id and issues a fresh one", async () => {
  const send = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", send);

  const response = await viewRoute.POST(
    post("/view", { cookie: "zukx_vid=../../etc/passwd" }),
    params,
  );

  expect(response.headers.get("set-cookie")).toMatch(
    /^zukx_vid=[0-9a-f-]{36};/,
  );
  expect(claims(send).vid).not.toContain("passwd");
});

it("marks the cookie Secure on an https origin", async () => {
  vi.stubEnv("ZUKX_APP_ORIGIN", "https://zukx.blog");
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response(null, { status: 204 })),
  );

  const response = await viewRoute.POST(
    new Request("https://zukx.blog/api/posts/" + postId + "/view", {
      method: "POST",
      headers: { origin: "https://zukx.blog" },
    }),
    params,
  );

  expect(response.headers.get("set-cookie")).toContain("Secure");
});

it("sends a signed-in reader as their account, and retires the guest cookie once merged", async () => {
  const send = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", send);

  // No guest cookie: nothing to issue and nothing to clear.
  const fresh = await viewRoute.POST(
    post("/view", { cookie: ownerCookie() }),
    params,
  );
  expect(fresh.headers.get("set-cookie")).toBeNull();
  expect(claims(send)).toMatchObject({ sub: authorFixture.id });
  expect(claims(send).vid).toBeUndefined();

  // A leftover guest cookie travels along so the backend can merge it, then is expired.
  send.mockClear();
  const merged = await viewRoute.POST(
    post("/view", { cookie: ownerCookie() + "; zukx_vid=" + visitor }),
    params,
  );
  expect(claims(send)).toMatchObject({ sub: authorFixture.id, vid: visitor });
  expect(merged.headers.get("set-cookie")).toMatch(
    /^zukx_vid=; Path=\/; Max-Age=0; HttpOnly/,
  );
});

it("keeps the guest cookie when the backend could not merge it", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response("{}", { status: 503 })),
  );
  const response = await viewRoute.POST(
    post("/view", { cookie: ownerCookie() + "; zukx_vid=" + visitor }),
    params,
  );
  expect(response.status).toBe(503);
  expect(response.headers.get("set-cookie")).toBeNull();
});

it("forwards reading progress, relays the read answer, and refuses cross-origin writes", async () => {
  const send = vi
    .fn()
    .mockImplementation(() => Promise.resolve(Response.json({ read: true })));
  vi.stubGlobal("fetch", send);

  const body = JSON.stringify({ scrollPercent: 80, activeSeconds: 5 });
  const ok = await progressRoute.POST(
    post("/read-progress", { "content-type": "application/json" }, body),
    params,
  );
  expect(ok.status).toBe(200);
  expect(await ok.json()).toEqual({ read: true });
  expect(send.mock.calls[0][1].body).toBe(body);

  send.mockClear();
  const blocked = await progressRoute.POST(
    new Request(origin + "/api/posts/" + postId + "/read-progress", {
      method: "POST",
      headers: {
        origin: "https://evil.example",
        "content-type": "application/json",
      },
      body,
    }),
    params,
  );
  expect(blocked.status).toBe(403);
  expect(send).not.toHaveBeenCalled();
});

it("rejects a post id that is not a UUID before calling the backend", async () => {
  const send = vi.fn();
  vi.stubGlobal("fetch", send);

  const response = await viewRoute.POST(post("/view"), {
    params: Promise.resolve({ postId: "../admin" }),
  });

  expect(response.status).toBe(404);
  expect(send).not.toHaveBeenCalled();
});

it("relays readership counts as no-store for guests", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(Response.json({ uniqueViews: 12 })),
  );

  const response = await readershipRoute.GET(
    new Request(origin + "/api/posts/" + postId + "/readership"),
    params,
  );

  expect(await response.json()).toEqual({ uniqueViews: 12 });
  expect(response.headers.get("cache-control")).toBe("no-store");
});
