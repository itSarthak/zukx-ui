import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET as start } from "@/app/auth/google/start/route";
import { GET as callback } from "@/app/api/auth/callback/google/route";
import { authorFixture } from "../fixtures/author-publishing";

const origin = "http://localhost:3000";
const callbackPath = "/api/auth/callback/google";
const article = "/@mira/field-notes";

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
});

function startResponse() {
  const authorization = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authorization.searchParams.set("redirect_uri", origin + callbackPath);
  return Response.json({
    authorizationUrl: authorization.href,
    transaction: "fixture-transaction",
  });
}

function cookiesOf(response: Response): Record<string, string> {
  return Object.fromEntries(
    response.headers.getSetCookie().map((cookie) => {
      const [pair] = cookie.split(";");
      const at = pair.indexOf("=");
      return [pair.slice(0, at), pair.slice(at + 1)];
    }),
  );
}

async function signInAs(returnTo: string | null, setupStep: number) {
  const send = vi
    .fn()
    .mockResolvedValueOnce(startResponse())
    .mockResolvedValueOnce(
      Response.json({ authorId: authorFixture.id, setupStep }),
    );
  vi.stubGlobal("fetch", send);
  const query =
    returnTo === null
      ? ""
      : "?intent=reader&returnTo=" + encodeURIComponent(returnTo);
  const started = await start(
    new Request(origin + "/auth/google/start" + query),
  );
  const cookies = cookiesOf(started);
  const cookie = Object.entries(cookies)
    .filter(([, value]) => value !== "")
    .map(([name, value]) => name + "=" + value)
    .join("; ");
  const finished = await callback(
    new Request(origin + callbackPath + "?state=state&code=code", {
      headers: { cookie },
    }),
  );
  return { started, finished, cookies };
}

it("returns a reader to the article without onboarding", async () => {
  const { finished } = await signInAs(article, 1);
  expect(finished.headers.get("location")).toBe(origin + article);
  expect(finished.headers.getSetCookie().join("\n")).toContain("zukx_session=");
});

it("keeps the author flow unchanged without reader intent", async () => {
  const { finished } = await signInAs(null, 1);
  expect(finished.headers.get("location")).toBe(origin + "/onboarding");
  const done = await signInAs(null, 5);
  expect(done.finished.headers.get("location")).toBe(origin + "/");
});

it.each([
  "//evil.example/path",
  "https://evil.example/",
  "/\\evil.example",
  "javascript:alert(1)",
  "@mira/field-notes",
  "/@mira/field-notes\r\nSet-Cookie: x=1",
  "/" + "a".repeat(600),
])("ignores the unsafe returnTo %j", async (unsafe) => {
  const { started, finished } = await signInAs(unsafe, 1);
  expect(started.headers.get("location")).toContain("accounts.google.com");
  expect(finished.headers.get("location")).toBe(origin + "/onboarding");
});

it("stores returnTo in a signed, HttpOnly cookie and rejects a tampered one", async () => {
  const send = vi.fn().mockResolvedValue(startResponse());
  vi.stubGlobal("fetch", send);
  const started = await start(
    new Request(
      origin +
        "/auth/google/start?intent=reader&returnTo=" +
        encodeURIComponent(article),
    ),
  );
  const raw = started.headers
    .getSetCookie()
    .find((cookie) => cookie.startsWith("zukx_oauth_return="))!;
  expect(raw).toMatch(/HttpOnly/i);
  expect(raw).toMatch(/SameSite=Lax/i);
  expect(raw).not.toContain(article);

  const forged = "zukx_oauth_return=" + raw.split("=")[1].split(";")[0] + "x";
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue(
        Response.json({ authorId: authorFixture.id, setupStep: 1 }),
      ),
  );
  const finished = await callback(
    new Request(origin + callbackPath + "?state=s&code=c", {
      headers: { cookie: "zukx_oauth=transaction; " + forged },
    }),
  );
  expect(finished.headers.get("location")).toBe(origin + "/onboarding");
});

it("clears the return cookie when sign-in fails", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(Response.json({}, { status: 401 })),
  );
  const failed = await callback(
    new Request(origin + callbackPath + "?state=s&code=c", {
      headers: { cookie: "zukx_oauth=transaction" },
    }),
  );
  expect(failed.headers.getSetCookie().join("\n")).toContain(
    "zukx_oauth_return=;",
  );
});
