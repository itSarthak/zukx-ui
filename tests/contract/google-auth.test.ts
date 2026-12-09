import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET as start } from "@/app/auth/google/start/route";
import { GET as callback } from "@/app/api/auth/callback/google/route";
import { POST as signOut } from "@/app/auth/sign-out/route";
import { proxy } from "@/proxy";
import { NextRequest } from "next/server";
import { ownerCookie, authorFixture } from "../fixtures/author-publishing";

const origin = "http://localhost:3000";
const callbackPath = "/api/auth/callback/google";

beforeEach(() => {
  vi.stubEnv("ZUKX_APP_ORIGIN", origin);
  vi.stubEnv("ZUKX_QUARKUS_URL", "http://localhost:8080");
  vi.stubEnv("ZUKX_WARM_BACKEND_ON_SIGN_IN", "false");
  vi.stubEnv(
    "ZUKX_SERVICE_SIGNING_SECRET",
    "integration-only-service-signing-key",
  );
  vi.stubEnv("ZUKX_SESSION_SECRET", "integration-only-browser-session-key");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("starts Google sign-in and verifies the callback through Quarkus", async () => {
  const authorization = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authorization.searchParams.set("redirect_uri", origin + callbackPath);
  const send = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({
        authorizationUrl: authorization.href,
        transaction: "fixture-transaction",
      }),
    )
    .mockResolvedValueOnce(
      Response.json({ authorId: authorFixture.id, setupStep: 1 }),
    );
  vi.stubGlobal("fetch", send);

  const started = await start(new Request(origin + "/auth/google/start"));
  expect(started.headers.get("location")).toBe(authorization.href);
  const setTransaction = started.headers.get("set-cookie")!;
  expect(setTransaction).toContain("HttpOnly");
  expect(setTransaction).toMatch(/SameSite=Lax/i);

  const response = await callback(
    new Request(origin + callbackPath + "?state=state&code=code", {
      headers: { cookie: setTransaction.split(";")[0] },
    }),
  );
  expect(response.headers.get("location")).toBe(origin + "/onboarding");
  expect(response.headers.getSetCookie()).toEqual(
    expect.arrayContaining([
      expect.stringContaining("zukx_session="),
      expect.stringContaining("Max-Age=86400"),
      expect.stringContaining("Max-Age=0"),
    ]),
  );
  expect(JSON.parse(send.mock.calls[1][1].body)).toEqual({
    code: "code",
    state: "state",
    transaction: "fixture-transaction",
  });
});

it("clears a failed transaction without setting a session", async () => {
  const send = vi.fn().mockResolvedValue(Response.json({}, { status: 401 }));
  vi.stubGlobal("fetch", send);
  const response = await callback(
    new Request(origin + callbackPath + "?state=wrong&code=secret", {
      headers: { cookie: "zukx_oauth=transaction" },
    }),
  );
  const cookies = response.headers.getSetCookie();
  // Only the OAuth transaction and reader-return cookies are cleared; no session is set.
  expect(cookies).toHaveLength(2);
  expect(cookies.every((cookie) => cookie.includes("Max-Age=0"))).toBe(true);
  expect(cookies.join("\n")).not.toContain("zukx_session=");
  expect(response.headers.get("location")).toBe(
    origin + "/login?signin=failed",
  );
});

it("signs the OAuth start request after a sleeping backend wakes", async () => {
  vi.useFakeTimers();
  vi.stubEnv("ZUKX_WARM_BACKEND_ON_SIGN_IN", "true");
  const authorization = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authorization.searchParams.set("redirect_uri", origin + callbackPath);
  const send = vi
    .fn()
    .mockImplementationOnce(async () => {
      vi.advanceTimersByTime(60_000);
      return new Response(null, { status: 204 });
    })
    .mockResolvedValueOnce(
      Response.json({
        authorizationUrl: authorization.href,
        transaction: "fixture-transaction",
      }),
    );
  vi.stubGlobal("fetch", send);

  const started = await start(new Request(origin + "/auth/google/start"));
  expect(started.headers.get("location")).toBe(authorization.href);
  expect(send.mock.calls[0][0].pathname).toBe("/api/v1/health/live");
  expect(send.mock.calls[0][1].headers.has("authorization")).toBe(false);
  const assertion = send.mock.calls[1][1].headers.get("authorization");
  const claims = JSON.parse(
    Buffer.from(assertion.split(".")[1], "base64url").toString("utf8"),
  );
  expect(claims.iat).toBe(Math.floor(Date.now() / 1000));
});

it("requires the backend liveness response before starting Google sign-in", async () => {
  vi.stubEnv("ZUKX_WARM_BACKEND_ON_SIGN_IN", "true");
  const send = vi.fn().mockResolvedValue(new Response("Starting service"));
  vi.stubGlobal("fetch", send);

  const response = await start(new Request(origin + "/auth/google/start"));
  expect(response.headers.get("location")).toBe(
    origin + "/login?signin=failed",
  );
  expect(send).toHaveBeenCalledTimes(1);
});

it("rolls an active browser's session and clears just its cookie on sign-out", async () => {
  vi.useFakeTimers();
  const cookie = ownerCookie();
  vi.advanceTimersByTime(60_000);
  const continued = proxy(
    new NextRequest(origin + "/posts", { headers: { cookie } }),
  );
  const renewed = continued.cookies.get("zukx_session")!;
  expect(renewed.maxAge).toBe(86400);
  expect(renewed.httpOnly).toBe(true);
  expect(cookie).not.toContain(renewed.value);

  expect(
    (await signOut(new Request(origin + "/auth/sign-out", { method: "POST" })))
      .status,
  ).toBe(403);
  const signedOut = await signOut(
    new Request(origin + "/auth/sign-out", {
      method: "POST",
      headers: { origin, cookie },
    }),
  );
  expect(signedOut.headers.getSetCookie()).toEqual([
    expect.stringContaining("zukx_session=;"),
  ]);
});
