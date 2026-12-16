import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  GET as trapGet,
  POST as trapPost,
} from "@/app/api/client-verify/route";
import {
  DELETE as inspectDelete,
  GET as inspectGet,
} from "@/app/api/me/honeypot/route";
import robots from "@/app/robots";
import { proxy } from "@/proxy";
import {
  clearHoneypotState,
  HONEYPOT_TRAP_COOKIE,
  HONEYPOT_TRAP_PATH,
} from "@/shared/server/honeypot";
import { authorFixture, ownerCookie } from "../fixtures/author-publishing";

const origin = "http://localhost:3000";

beforeEach(() => {
  clearHoneypotState();
  vi.stubEnv("ZUKX_APP_ORIGIN", origin);
  vi.stubEnv("ZUKX_SESSION_SECRET", "integration-only-browser-session-key");
});

afterEach(() => {
  clearHoneypotState();
  vi.unstubAllEnvs();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it("disallows the honeypot path and private routes in robots.txt", () => {
  expect(robots()).toEqual({
    rules: [
      {
        userAgent: "*",
        disallow: expect.arrayContaining([HONEYPOT_TRAP_PATH]),
      },
    ],
    sitemap: `${origin}/sitemap.xml`,
  });
});

it("records trap hits and immediately drops subsequent requests from the same IP", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

  const trapResponse = await trapGet(
    new Request(origin + HONEYPOT_TRAP_PATH, {
      headers: {
        "cf-connecting-ip": "203.0.113.42",
        "user-agent": "AggressiveBot/1.0",
      },
    }),
  );

  expect(trapResponse.status).toBe(403);
  expect(trapResponse.headers.get("x-zukx-blocked")).toBe("honeypot");
  expect(trapResponse.headers.get("set-cookie")).toContain(
    `${HONEYPOT_TRAP_COOKIE}=1`,
  );

  const droppedHome = proxy(
    new NextRequest(origin + "/", {
      headers: {
        "cf-connecting-ip": "203.0.113.42",
        "user-agent": "AggressiveBot/1.0",
      },
    }),
  );
  expect(droppedHome.status).toBe(403);
  expect(droppedHome.headers.get("x-zukx-blocked")).toBe("honeypot");

  const droppedAuth = proxy(
    new NextRequest(origin + "/auth/google/start", {
      headers: { "cf-connecting-ip": "203.0.113.42" },
    }),
  );
  expect(droppedAuth.status).toBe(403);

  const cleanVisitor = proxy(
    new NextRequest(origin + "/", {
      headers: { "cf-connecting-ip": "198.51.100.10" },
    }),
  );
  expect(cleanVisitor.status).toBe(200);

  expect(warn).toHaveBeenCalledWith(
    "honeypot_triggered",
    expect.objectContaining({
      type: "trap_hit",
      ip: expect.stringMatching(/^[a-f0-9]{64}$/),
      reason: "trap_link",
    }),
  );
  expect(warn).toHaveBeenCalledWith(
    "honeypot_request_dropped",
    expect.objectContaining({
      type: "request_dropped",
      ip: expect.stringMatching(/^[a-f0-9]{64}$/),
      path: "/",
    }),
  );
});

it("drops requests carrying the trap cookie even without IP headers and expires blocks after TTL", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-01T00:00:00Z"));
  vi.stubEnv("ZUKX_HONEYPOT_BLOCK_TTL_SECONDS", "60");
  vi.spyOn(console, "warn").mockImplementation(() => {});

  const formHit = await trapPost(
    new Request(origin + HONEYPOT_TRAP_PATH, {
      method: "POST",
      headers: { "cf-connecting-ip": "198.51.100.77" },
    }),
  );
  expect(formHit.status).toBe(403);

  const cookieBlocked = proxy(
    new NextRequest(origin + "/", {
      headers: { cookie: `${HONEYPOT_TRAP_COOKIE}=1` },
    }),
  );
  expect(cookieBlocked.status).toBe(403);

  vi.advanceTimersByTime(61_000);

  const afterExpiry = proxy(
    new NextRequest(origin + "/", {
      headers: { "cf-connecting-ip": "198.51.100.77" },
    }),
  );
  expect(afterExpiry.status).toBe(200);
});

it("protects the honeypot inspection endpoint and lets an admin view and clear blocks", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});

  expect(
    (await inspectGet(new Request(origin + "/api/me/honeypot"))).status,
  ).toBe(401);

  vi.stubEnv("ZUKX_HONEYPOT_ADMIN_IDS", "11111111-1111-4111-8111-111111111111");
  expect(
    (
      await inspectGet(
        new Request(origin + "/api/me/honeypot", {
          headers: { cookie: ownerCookie() },
        }),
      )
    ).status,
  ).toBe(403);

  vi.stubEnv("ZUKX_HONEYPOT_ADMIN_IDS", authorFixture.id);

  await trapPost(
    new Request(origin + HONEYPOT_TRAP_PATH, {
      method: "POST",
      headers: {
        "cf-connecting-ip": "203.0.113.99",
        "user-agent": "SpamBot/2.0",
      },
    }),
  );
  proxy(
    new NextRequest(origin + "/", {
      headers: { "cf-connecting-ip": "203.0.113.99" },
    }),
  );

  // Admin can still reach /api/me/honeypot even from the same IP.
  const adminProxy = proxy(
    new NextRequest(origin + "/api/me/honeypot", {
      headers: { "cf-connecting-ip": "203.0.113.99", cookie: ownerCookie() },
    }),
  );
  expect(adminProxy.status).toBe(200);

  const snapshotRes = await inspectGet(
    new Request(origin + "/api/me/honeypot", {
      headers: { cookie: ownerCookie() },
    }),
  );
  expect(snapshotRes.status).toBe(200);
  const snapshot = await snapshotRes.json();
  expect(snapshot.summary).toMatchObject({
    totalTrapHits: 1,
    totalDroppedRequests: 1,
    activeBlockedCount: 1,
  });
  expect(snapshot.blockedClients[0]).toMatchObject({
    ip: expect.stringMatching(/^[a-f0-9]{64}$/),
    reason: "trap_form",
    hitCount: 1,
    droppedCount: 1,
    lastPath: "/",
  });
  expect(snapshot.recentEvents).toHaveLength(2);
  expect(snapshot.recentEvents[0].type).toBe("request_dropped");
  expect(snapshot.recentEvents[1].type).toBe("trap_hit");

  // Unblocking requires same-origin mutation guard.
  expect(
    (
      await inspectDelete(
        new Request(origin + "/api/me/honeypot?ip=203.0.113.99", {
          method: "DELETE",
          headers: { cookie: ownerCookie() },
        }),
      )
    ).status,
  ).toBe(403);

  const unblockRes = await inspectDelete(
    new Request(origin + "/api/me/honeypot?ip=203.0.113.99", {
      method: "DELETE",
      headers: { origin, cookie: ownerCookie() },
    }),
  );
  expect(unblockRes.status).toBe(200);
  expect(await unblockRes.json()).toEqual({
    clearedAll: false,
    removedIp: snapshot.blockedClients[0].ip,
  });

  expect(
    proxy(
      new NextRequest(origin + "/", {
        headers: { "cf-connecting-ip": "203.0.113.99" },
      }),
    ).status,
  ).toBe(200);
});
