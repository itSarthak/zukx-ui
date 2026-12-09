import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as route from "@/app/api/me/notifications/realtime-token/route";
import { verifyToken } from "@/shared/server/signed-token";
import { authorFixture, ownerCookie } from "../fixtures/author-publishing";

const origin = "http://localhost:3000";
const supabaseKey = "supabase-jwt-signing-key-for-tests-only-0123";
const forged = "0f8fad5b-d9cb-469f-a165-70867728950e";

beforeEach(() => {
  vi.stubEnv("ZUKX_APP_ORIGIN", origin);
  vi.stubEnv("ZUKX_SESSION_SECRET", "integration-only-browser-session-key");
  vi.stubEnv("ZUKX_SUPABASE_JWT_SECRET", supabaseKey);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const post = (
  init: { cookie?: string | null; origin?: string; body?: unknown } = {},
) =>
  new Request(origin + "/api/me/notifications/realtime-token?sub=" + forged, {
    method: "POST",
    headers: {
      origin: init.origin ?? origin,
      ...(init.cookie === null ? {} : { cookie: init.cookie ?? ownerCookie() }),
      "content-type": "application/json",
    },
    body: JSON.stringify(init.body ?? {}),
  });

it("only answers POST", () => {
  expect(Object.keys(route).filter((key) => /^[A-Z]+$/.test(key))).toEqual([
    "POST",
  ]);
});

it("mints a 300 second token for the session account and its own topic", async () => {
  const send = vi.fn();
  vi.stubGlobal("fetch", send);
  const before = Math.floor(Date.now() / 1000);
  const response = await route.POST(
    post({ body: { sub: forged, topic: "notifications:" + forged } }),
  );
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  const body = await response.json();
  expect(body.topic).toBe("notifications:" + authorFixture.id);

  const claims = verifyToken(body.token, supabaseKey) as Record<
    string,
    unknown
  >;
  expect(claims).not.toBeNull();
  expect(claims.sub).toBe(authorFixture.id);
  expect(claims.role).toBe("authenticated");
  expect(claims.aud).toBe("authenticated");
  expect((claims.exp as number) - (claims.iat as number)).toBe(300);
  expect(claims.iat as number).toBeGreaterThanOrEqual(before);
  expect(new Date(body.expiresAt).getTime() / 1000).toBe(claims.exp);
  expect(JSON.stringify(body)).not.toContain(supabaseKey);
  expect(send, "Quarkus is not involved").not.toHaveBeenCalled();
});

it("adds the Supabase signing key id as kid when one is configured", async () => {
  vi.stubEnv("ZUKX_SUPABASE_JWT_KID", "23dfb3af-f8ca-4f9b-89f4-2beac0499503");
  const response = await route.POST(post());
  expect(response.status).toBe(200);
  const { token } = await response.json();
  const head = JSON.parse(
    Buffer.from(token.split(".")[0], "base64url").toString("utf8"),
  );
  expect(head).toEqual({
    alg: "HS256",
    typ: "JWT",
    kid: "23dfb3af-f8ca-4f9b-89f4-2beac0499503",
  });
});

it("refuses a malformed key id instead of minting a token Supabase would reject", async () => {
  vi.stubEnv("ZUKX_SUPABASE_JWT_KID", "not a valid id!");
  expect((await route.POST(post())).status).toBe(500);
});

it("never signs for another account, whatever the caller sends", async () => {
  const response = await route.POST(
    post({ body: { sub: forged, accountId: forged } }),
  );
  const claims = verifyToken(
    (await response.json()).token,
    supabaseKey,
  ) as Record<string, unknown>;
  expect(claims.sub).toBe(authorFixture.id);
  expect(claims.sub).not.toBe(forged);
});

it("requires a session and a same-origin request", async () => {
  expect((await route.POST(post({ cookie: null }))).status).toBe(401);
  expect(
    (await route.POST(post({ origin: "https://evil.example" }))).status,
  ).toBe(403);
});

it("fails safely when the signing key is missing or too short", async () => {
  vi.stubEnv("ZUKX_SUPABASE_JWT_SECRET", "short");
  const response = await route.POST(post());
  expect(response.status).toBeGreaterThanOrEqual(500);
  expect(await response.text()).not.toContain("short");
});

it("signs with a key the session secret cannot forge", async () => {
  const body = await (await route.POST(post())).json();
  expect(
    verifyToken(body.token, "integration-only-browser-session-key"),
  ).toBeNull();
});
