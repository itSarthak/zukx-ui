import { expect, it } from "vitest";
import { exactCount, viewsLabel } from "@/features/readership/format";
import { readDepth } from "@/features/readership/tracking";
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

it("reads only a well-formed visitor id from the cookie header", () => {
  const request = (cookie: string) =>
    new Request("http://localhost/", { headers: { cookie } });
  expect(readVisitorCookie(request("a=1; zukx_vid=" + id))).toBe(id);
  expect(readVisitorCookie(request("zukx_vid=not-a-uuid"))).toBeNull();
  expect(readVisitorCookie(request("other=" + id))).toBeNull();
  expect(readVisitorCookie(new Request("http://localhost/"))).toBeNull();
});

it("writes a cookie that scripts cannot read", () => {
  const header = visitorCookieHeader(id, new Request("http://localhost:3000/"));
  expect(header).toBe(
    `zukx_vid=${id}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax`,
  );
});
