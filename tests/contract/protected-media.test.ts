import { expect, it, vi } from "vitest";
import { GET } from "@/app/media/[assetId]/route";

it("does not reuse a prior public response after visibility changes", async () => {
  const id = "ba5e2e70-5419-4c29-a684-d4beced33aa4";
  const request = new Request("http://localhost:3000/media/" + id);
  const params = { params: Promise.resolve({ assetId: id }) };
  const send = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(
      new Response(new Uint8Array([1, 2, 3]), {
        headers: { "Content-Type": "image/png" },
      }),
    )
    .mockResolvedValueOnce(
      Response.json({ location: "internal.example" }, { status: 404 }),
    );
  try {
    const first = await GET(request, params);
    expect(first.status).toBe(200);
    expect(first.headers.get("cache-control")).toBe("no-store");
    const second = await GET(request, params);
    expect(second.status).toBe(404);
    expect(second.headers.get("cache-control")).toBe("no-store");
    expect(await second.text()).not.toContain("internal.example");
    expect(send).toHaveBeenCalledTimes(2);
  } finally {
    send.mockRestore();
  }
});
