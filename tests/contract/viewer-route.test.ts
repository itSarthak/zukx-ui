import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET } from "@/app/api/auth/viewer/route";
import { ownerCookie } from "../fixtures/author-publishing";

const origin = "http://localhost:3000";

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

it("answers a guest with a null viewer and never calls the backend", async () => {
  const send = vi.fn();
  vi.stubGlobal("fetch", send);
  const response = await GET(new Request(origin + "/api/auth/viewer"));
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual({ viewer: null });
  expect(send).not.toHaveBeenCalled();
});

it("returns only the display name and tone for a signed-in reader", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      Response.json({
        displayName: "Mira Writer",
        avatarTone: 3,
        email: "must-not-leak@example.test",
      }),
    ),
  );
  const response = await GET(
    new Request(origin + "/api/auth/viewer", {
      headers: { cookie: ownerCookie() },
    }),
  );
  expect(response.headers.get("cache-control")).toBe("no-store");
  const body = await response.json();
  expect(body).toEqual({
    viewer: { displayName: "Mira Writer", avatarTone: 3 },
  });
  expect(JSON.stringify(body)).not.toContain("must-not-leak");
});

it("treats an unknown or unreachable account as signed out", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(Response.json({}, { status: 404 }))
      .mockRejectedValueOnce(new Error("down")),
  );
  const headers = { cookie: ownerCookie() };
  const missing = await GET(
    new Request(origin + "/api/auth/viewer", { headers }),
  );
  expect(await missing.json()).toEqual({ viewer: null });
  const down = await GET(new Request(origin + "/api/auth/viewer", { headers }));
  expect(down.status).toBe(200);
  expect(await down.json()).toEqual({ viewer: null });
});
