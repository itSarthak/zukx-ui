import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as viewRoute from "@/app/api/posts/[postId]/view/route";
import * as readRoute from "@/app/api/posts/[postId]/read/route";
import * as readershipRoute from "@/app/api/posts/[postId]/readership/route";
import { readershipBindings } from "@/features/readership/rate-limit";
import { visitorCookieHeader } from "@/features/readership/visitor-cookie";
import { authorFixture, ownerCookie } from "../fixtures/author-publishing";

const origin = "http://localhost:3000";
const postId = "4d7c386b-809c-440b-b3e4-b45b793d50ae";
const params = { params: Promise.resolve({ postId }) };
const visitor = "0f0c4b3a-6a52-4f0b-9d8e-3d0c9d2f6a11";
const url = origin + "/api/posts/" + postId;
const claim = JSON.stringify({
  scrollPercent: 80,
  activeSeconds: 10,
  start: "start",
});

beforeEach(() => {
  vi.stubEnv("ZUKX_APP_ORIGIN", origin);
  vi.stubEnv("ZUKX_QUARKUS_URL", "http://localhost:8080");
  vi.stubEnv(
    "ZUKX_SERVICE_SIGNING_SECRET",
    "integration-only-service-signing-key",
  );
  vi.stubEnv("ZUKX_SESSION_SECRET", "integration-only-browser-session-key");
  vi.stubEnv("ZUKX_TRUSTED_PROXY_HEADER", undefined);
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
  return new Request(url + path, {
    method: "POST",
    headers: {
      origin,
      ...(body ? { "content-type": "application/json" } : {}),
      ...headers,
    },
    body,
  });
}

function claims(send: ReturnType<typeof vi.fn>) {
  const token = new Headers(send.mock.lastCall![1].headers)
    .get("authorization")!
    .split(".")[1];
  return JSON.parse(Buffer.from(token, "base64url").toString());
}

function signedCookie() {
  return visitorCookieHeader(visitor, new Request(origin)).split(";")[0];
}

function backend(data: object = { track: true, start: "start" }, status = 200) {
  const send = vi.fn<typeof fetch>(async () => Response.json(data, { status }));
  vi.stubGlobal("fetch", send);
  return send;
}

function mockLimit(cap: number) {
  const counts = new Map<string, number>();
  return vi.fn(async ({ key }: { key: string }) => {
    const used = (counts.get(key) ?? 0) + 1;
    counts.set(key, used);
    return { success: used <= cap };
  });
}

it("exposes view and read as POST only, and readership as GET only", () => {
  const methods = (module: object) =>
    Object.keys(module).filter((key) => /^[A-Z]+$/.test(key));
  expect(methods(viewRoute)).toEqual(["POST"]);
  expect(methods(readRoute)).toEqual(["POST"]);
  expect(methods(readershipRoute)).toEqual(["GET"]);
});

it("issues a signed, long-lived guest cookie and reuses its visitor id", async () => {
  const send = backend();
  const response = await viewRoute.POST(post("/view"), params);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ track: true, start: "start" });
  const cookie = response.headers.get("set-cookie")!;
  const issued = /^zukx_vid=([0-9a-f-]{36})\.[A-Za-z0-9_-]{43};/.exec(
    cookie,
  )![1];
  expect(cookie).toContain("Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax");
  expect(claims(send)).toMatchObject({ vid: issued });
  expect(claims(send)).not.toHaveProperty("sub");
  expect(claims(send)).not.toHaveProperty("fp");
  expect(claims(send)).not.toHaveProperty("vnew");

  const repeat = await viewRoute.POST(
    post("/view", { cookie: cookie.split(";")[0] }),
    params,
  );
  expect(repeat.headers.get("set-cookie")).toBeNull();
  expect(claims(send).vid).toBe(issued);
});

it.each(["unsigned", "forged"])(
  "replaces a %s guest cookie on view",
  async (kind) => {
    const send = backend();
    const cookie =
      kind === "unsigned"
        ? "zukx_vid=" + visitor
        : signedCookie().replace(
            visitor,
            "bd365faa-ff41-4d53-9bba-cfc70fa14e81",
          );
    const response = await viewRoute.POST(post("/view", { cookie }), params);
    expect(response.headers.get("set-cookie")).toMatch(
      /^zukx_vid=[0-9a-f-]{36}\.[\w-]{43};/,
    );
    expect(claims(send).vid).not.toBe(
      cookie.slice("zukx_vid=".length).split(".")[0],
    );
  },
);

it("marks the cookie Secure on an https origin", async () => {
  vi.stubEnv("ZUKX_APP_ORIGIN", "https://zukx.blog");
  backend();
  const response = await viewRoute.POST(
    new Request("https://zukx.blog/api/posts/" + postId + "/view", {
      method: "POST",
      headers: { origin: "https://zukx.blog" },
    }),
    params,
  );
  expect(response.headers.get("set-cookie")).toContain("Secure");
});

it("limits new ids to 60 per IPv6 network without charging existing cookies to that cap", async () => {
  const send = backend();
  const limit = mockLimit(60);
  await readershipBindings.run(
    { READERSHIP_NEW_VISITOR: { limit } },
    async () => {
      for (let i = 0; i < 60; i++) {
        const response = await viewRoute.POST(
          post("/view", {
            "cf-connecting-ip": `2001:db8:1:2::${i.toString(16)}`,
          }),
          params,
        );
        expect(response.status).toBe(200);
      }
      const capped = await viewRoute.POST(
        post("/view", {
          "cf-connecting-ip": "2001:0db8:0001:0002::af",
        }),
        params,
      );
      expect(capped.status).toBe(204);
      expect(capped.headers.get("set-cookie")).toBeNull();
      expect(send).toHaveBeenCalledTimes(60);
      expect(limit.mock.calls[0][0].key).toMatch(/^[a-f0-9]{64}$/);
      expect(limit.mock.calls[60][0]).toEqual(limit.mock.calls[0][0]);

      const existing = await viewRoute.POST(
        post("/view", {
          "cf-connecting-ip": "2001:db8:1:2::af",
          cookie: signedCookie(),
        }),
        params,
      );
      expect(existing.status).toBe(200);
      expect(limit).toHaveBeenCalledTimes(61);
      expect(
        (
          await viewRoute.POST(
            post("/view", {
              "cf-connecting-ip": "2001:db8:1:3::1",
            }),
            params,
          )
        ).status,
      ).toBe(200);
    },
  );
});

it("shares the 300-write cap across view and read and groups unknown IPs", async () => {
  const send = backend();
  const limit = mockLimit(300);
  await readershipBindings.run({ READERSHIP_WRITE: { limit } }, async () => {
    for (let i = 0; i < 300; i++) {
      const response = await viewRoute.POST(
        post("/view", {
          "x-forwarded-for": `203.0.113.${i % 255}`,
          cookie: signedCookie(),
        }),
        params,
      );
      expect(response.status).toBe(200);
    }
    const blocked = await readRoute.POST(
      post("/read", { "x-real-ip": "203.0.113.99" }, claim),
      params,
    );
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toBe("60");
    expect(send).toHaveBeenCalledTimes(300);
    expect(limit.mock.calls[300][0]).toEqual({ key: "unknown" });
  });
});

it("skips both bot writes before calling the bindings or backend", async () => {
  const send = backend();
  const limit = mockLimit(0);
  const headers = {
    "user-agent":
      "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
  };
  await readershipBindings.run(
    { READERSHIP_WRITE: { limit }, READERSHIP_NEW_VISITOR: { limit } },
    async () => {
      const view = await viewRoute.POST(post("/view", headers), params);
      expect(view.status).toBe(204);
      expect(view.headers.get("set-cookie")).toBeNull();
      const read = await readRoute.POST(post("/read", headers, claim), params);
      expect(await read.json()).toEqual({ read: false });
      expect(limit).not.toHaveBeenCalled();
      expect(send).not.toHaveBeenCalled();
    },
  );
});

it("clears the guest cookie after a successful signed-in write", async () => {
  const send = backend({ read: true });
  const response = await readRoute.POST(
    post(
      "/read",
      {
        cookie: ownerCookie() + "; " + signedCookie(),
      },
      claim,
    ),
    params,
  );
  expect(claims(send)).toMatchObject({ sub: authorFixture.id, vid: visitor });
  expect(response.headers.get("set-cookie")).toMatch(
    /^zukx_vid=; Path=\/; Max-Age=0; HttpOnly/,
  );
});

it("keeps the guest cookie after a rejected read and relays the reason", async () => {
  backend({ read: false, reason: "expired" }, 422);
  const response = await readRoute.POST(
    post(
      "/read",
      {
        cookie: ownerCookie() + "; " + signedCookie(),
      },
      claim,
    ),
    params,
  );
  expect(response.status).toBe(422);
  expect(await response.json()).toMatchObject({ reason: "expired" });
  expect(response.headers.get("set-cookie")).toBeNull();
});

it("forwards a cookieless claim without minting an id and refuses cross-origin writes", async () => {
  const send = backend({ read: true });
  const response = await readRoute.POST(post("/read", {}, claim), params);
  expect(await response.json()).toEqual({ read: true });
  expect(send).toHaveBeenCalledWith(
    expect.any(URL),
    expect.objectContaining({ body: claim }),
  );
  expect(claims(send)).not.toHaveProperty("vid");
  expect(response.headers.get("set-cookie")).toBeNull();

  send.mockClear();
  const blocked = await readRoute.POST(
    post("/read", { origin: "https://evil.example" }, claim),
    params,
  );
  expect(blocked.status).toBe(403);
  expect(send).not.toHaveBeenCalled();
});

it("rejects an invalid path UUID before calling the backend", async () => {
  const send = backend();
  const response = await viewRoute.POST(post("/view"), {
    params: Promise.resolve({ postId: "../admin" }),
  });
  expect(response.status).toBe(404);
  expect(send).not.toHaveBeenCalled();
});

it("requires a session for readership and relays the author's counts with no-store", async () => {
  const send = backend({ uniqueViews: 12, reads: 5 });
  const guest = await readershipRoute.GET(
    new Request(url + "/readership"),
    params,
  );
  expect(guest.status).toBe(401);
  expect(send).not.toHaveBeenCalled();
  const response = await readershipRoute.GET(
    new Request(url + "/readership", {
      headers: { cookie: ownerCookie() },
    }),
    params,
  );
  expect(await response.json()).toEqual({ uniqueViews: 12, reads: 5 });
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(claims(send).sub).toBe(authorFixture.id);
});

it("relays a non-author's backend denial", async () => {
  backend({}, 403);
  const response = await readershipRoute.GET(
    new Request(url + "/readership", {
      headers: { cookie: ownerCookie() },
    }),
    params,
  );
  expect(response.status).toBe(403);
});

it("limits an author's count requests per account", async () => {
  const send = backend({ uniqueViews: 3, reads: 1 });
  const limit = mockLimit(120);
  const request = () =>
    new Request(url + "/readership", {
      headers: { cookie: ownerCookie(authorFixture.id) },
    });
  await readershipBindings.run({ READERSHIP_COUNTS: { limit } }, async () => {
    for (let i = 0; i < 120; i++) {
      expect((await readershipRoute.GET(request(), params)).status).toBe(200);
    }
    const blocked = await readershipRoute.GET(request(), params);
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toBe("60");
  });
  expect(send).toHaveBeenCalledTimes(120);
  expect(limit.mock.calls[0][0]).toEqual({
    key: "account:" + authorFixture.id,
  });
});
