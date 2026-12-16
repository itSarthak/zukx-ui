import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { exactCount, viewsLabel } from "@/features/readership/format";
import { readDepth } from "@/features/readership/tracking";
import {
  dailyNetworkKey,
  extractClientIp,
  networkOf,
} from "@/shared/server/client-network";
import {
  readVisitorCookie,
  visitorCookieHeader,
} from "@/features/readership/visitor-cookie";

const id = "0f0c4b3a-6a52-4f0b-9d8e-3d0c9d2f6a11";

it("labels view counts the way the meta line reads", () => {
  expect(viewsLabel(1)).toBe("1 view");
  expect(viewsLabel(0)).toBe("0 views");
  expect(viewsLabel(999)).toBe("999 views");
  expect(viewsLabel(1248)).toBe("1.2K views");
  expect(viewsLabel(15300)).toBe("15.3K views");
  expect(exactCount(1248)).toBe("1,248");
});

it("measures how far down the article the reader has seen", () => {
  // Article starts 200px below the top of a 800px viewport and is 1000px tall.
  expect(readDepth(200, 1000, 800)).toBe(60);
  // Not yet reached.
  expect(readDepth(900, 1000, 800)).toBe(0);
  // Bottom of the article is on screen: fully seen, capped at 100.
  expect(readDepth(-600, 1000, 800)).toBe(100);
  expect(readDepth(-5000, 1000, 800)).toBe(100);
  expect(readDepth(0, 0, 800)).toBe(0);
});

beforeEach(() => {
  vi.stubEnv(
    "ZUKX_SERVICE_SIGNING_SECRET",
    "integration-only-service-signing-key",
  );
  vi.stubEnv("ZUKX_TRUSTED_PROXY_HEADER", undefined);
});
afterEach(() => vi.unstubAllEnvs());

it("accepts only a signed lowercase visitor UUID", () => {
  const request = (cookie: string) =>
    new Request("http://localhost/", { headers: { cookie } });
  const cookie = visitorCookieHeader(id, request("")).split(";")[0];
  expect(readVisitorCookie(request("a=1; " + cookie))).toBe(id);
  expect(readVisitorCookie(request("zukx_vid=" + id))).toBeNull();
  expect(
    readVisitorCookie(
      request(cookie.replace(id, "81936ac0-3eec-47e1-b4cb-3c46fb218a83")),
    ),
  ).toBeNull();
  expect(readVisitorCookie(request(cookie + ".extra"))).toBeNull();
  expect(readVisitorCookie(request("zukx_vid=not-a-uuid"))).toBeNull();
  expect(readVisitorCookie(request("other=" + id))).toBeNull();
  expect(readVisitorCookie(new Request("http://localhost/"))).toBeNull();
});

it("writes a cookie that scripts cannot read", () => {
  const header = visitorCookieHeader(id, new Request("http://localhost:3000/"));
  expect(header).toMatch(
    new RegExp(
      `^zukx_vid=${id}\\.[A-Za-z0-9_-]{43}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax$`,
    ),
  );
});

it("accepts only the Cloudflare header and the explicitly configured proxy header", () => {
  const ip = (headers: Record<string, string>) =>
    extractClientIp(new Request("http://localhost/", { headers }));
  const headers = {
    "x-real-ip": "203.0.113.1",
    "x-forwarded-for": "203.0.113.2, 10.0.0.1",
  };
  expect(ip(headers)).toBeNull();
  vi.stubEnv("ZUKX_TRUSTED_PROXY_HEADER", "X-Forwarded-For");
  expect(ip(headers)).toBe("203.0.113.2");
  expect(ip({ ...headers, "cf-connecting-ip": "203.0.113.3" })).toBe(
    "203.0.113.3",
  );
  vi.stubEnv("ZUKX_TRUSTED_PROXY_HEADER", "x-real-ip");
  expect(ip(headers)).toBe("203.0.113.1");
  expect(ip({ "x-real-ip": "203.0.113.999" })).toBeNull();
});

it("keys limits by IPv4 address or IPv6 /64 and rotates the hash daily", () => {
  const day = new Date("2026-12-13T12:00:00Z");
  const tomorrow = new Date("2026-12-14T00:00:00Z");
  expect(networkOf("::ffff:cb00:7109")).toBe("203.0.113.9");
  expect(networkOf("2001:db8::1")).toBe("2001:0db8:0000:0000");
  expect(dailyNetworkKey("2001:db8:1:2::1", day)).toBe(
    dailyNetworkKey("2001:0db8:0001:0002:1111:2222:3333:4444", day),
  );
  expect(dailyNetworkKey("2001:db8:1:2::1", day)).not.toBe(
    dailyNetworkKey("2001:db8:1:3::1", day),
  );
  expect(dailyNetworkKey("203.0.113.9", day)).not.toBe(
    dailyNetworkKey("203.0.113.10", day),
  );
  expect(dailyNetworkKey("203.0.113.9", day)).not.toBe(
    dailyNetworkKey("203.0.113.9", tomorrow),
  );
});
