// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import {
  ViewerProvider,
  useViewer,
} from "@/features/engagement/state/ViewerProvider";

afterEach(() => vi.unstubAllGlobals());

function Probe() {
  const { status, viewer } = useViewer();
  return (
    <p>
      {status}:{viewer ? viewer.displayName : "guest"}
    </p>
  );
}

it("loads the viewer from the BFF without email and exposes it to controls", async () => {
  const send = vi
    .fn()
    .mockResolvedValue(
      Response.json({ viewer: { displayName: "Mira Writer", avatarTone: 2 } }),
    );
  vi.stubGlobal("fetch", send);
  render(
    <ViewerProvider>
      <Probe />
    </ViewerProvider>,
  );
  expect(screen.getByText("loading:guest")).toBeInTheDocument();
  await waitFor(() =>
    expect(screen.getByText("ready:Mira Writer")).toBeInTheDocument(),
  );
  expect(send).toHaveBeenCalledWith(
    "/api/auth/viewer",
    expect.objectContaining({ cache: "no-store" }),
  );
});

it("treats a failed lookup as a guest instead of blocking the article", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
  render(
    <ViewerProvider>
      <Probe />
    </ViewerProvider>,
  );
  await waitFor(() =>
    expect(screen.getByText("ready:guest")).toBeInTheDocument(),
  );
});

it("uses a server-supplied viewer without fetching", () => {
  const send = vi.fn();
  vi.stubGlobal("fetch", send);
  render(
    <ViewerProvider initialViewer={{ displayName: "Ada", avatarTone: 0 }}>
      <Probe />
    </ViewerProvider>,
  );
  expect(screen.getByText("ready:Ada")).toBeInTheDocument();
  expect(send).not.toHaveBeenCalled();
});
