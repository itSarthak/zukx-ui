import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as likersRoute from "@/app/api/posts/[postId]/likes/route";
import { ownerCookie } from "../fixtures/author-publishing";

const origin = "http://localhost:3000";
const postId = "4d7c386b-809c-440b-b3e4-b45b793d50ae";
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

it("exposes the likers as GET only", () => {
  expect(
    Object.keys(likersRoute).filter((key) => /^[A-Z]+$/.test(key)),
  ).toEqual(["GET"]);
});

it("relays the likers with only the cursor and limit, as no-store, for a signed-in reader", async () => {
  const send = vi
    .fn()
    .mockResolvedValue(
      Response.json({ items: [], nextCursor: null, total: 0 }),
    );
  vi.stubGlobal("fetch", send);
  const response = await likersRoute.GET(
    new Request(
      origin +
        "/api/posts/" +
        postId +
        "/likes?cursor=abc.def&limit=20&authorId=forged",
      { headers: { cookie: ownerCookie() } },
    ),
    params,
  );
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(String(send.mock.calls[0][0])).toBe(
    "http://localhost:8080/api/v1/posts/" +
      postId +
      "/likes?cursor=abc.def&limit=20",
  );
});

it("turns guests away without contacting the backend", async () => {
  const send = vi.fn();
  vi.stubGlobal("fetch", send);
  const response = await likersRoute.GET(
    new Request(origin + "/api/posts/" + postId + "/likes"),
    params,
  );
  expect(response.status).toBe(401);
  expect(send).not.toHaveBeenCalled();
});
