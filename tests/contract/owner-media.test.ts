import { afterEach, expect, it, vi } from "vitest";
import { GET } from "@/app/api/me/assets/[assetId]/content/route";
import { ownerCookie, mediaFixture } from "../fixtures/author-publishing";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("requires an author session and streams an owned image without provider headers", async () => {
  vi.stubEnv("ZUKX_SESSION_SECRET", "integration-only-browser-session-key");
  vi.stubEnv(
    "ZUKX_SERVICE_SIGNING_SECRET",
    "integration-only-service-signing-key",
  );
  const send = vi.fn().mockResolvedValue(
    new Response(new Uint8Array([1, 2, 3]), {
      headers: {
        "content-type": "image/png",
        location: "https://provider.example/private",
      },
    }),
  );
  vi.stubGlobal("fetch", send);
  const path =
    "http://localhost:3000/api/me/assets/" + mediaFixture.id + "/content";
  const ctx = { params: Promise.resolve({ assetId: mediaFixture.id }) };
  expect((await GET(new Request(path), ctx)).status).toBe(401);
  expect(send).not.toHaveBeenCalled();
  const response = await GET(
    new Request(path, { headers: { cookie: ownerCookie() } }),
    ctx,
  );
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(response.headers.get("location")).toBeNull();
  expect(new Uint8Array(await response.arrayBuffer())).toEqual(
    new Uint8Array([1, 2, 3]),
  );
});
