// @vitest-environment jsdom
import { act, render, screen } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BackendWakeupFallback } from "@/shared/ui/loading/BackendWakeupFallback";
import { fetchWithRetryToast } from "@/shared/ui/loading/retry-action";

const refreshMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: refreshMock }),
}));
import {
  BusyButtonContent,
  ColdStartHint,
  Skeleton,
  Spinner,
  UploadOverlay,
} from "@/shared/ui/loading/LoadingPrimitives";
import {
  ArticleSkeleton,
  CanvasSkeleton,
  DashboardSkeleton,
  OnboardingSkeleton,
  WallSkeleton,
} from "@/shared/ui/loading/PageSkeletons";

describe("loading primitives", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders accessible spinner and upload overlay", () => {
    render(
      <>
        <Spinner label="Loading data" />
        <UploadOverlay label="Uploading photo…" />
        <Skeleton width={120} height={16} />
      </>,
    );

    expect(
      screen.getByRole("status", { name: "Loading data" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Uploading photo…")).toBeInTheDocument();
  });

  it("toggles BusyButtonContent between idle and busy labels", () => {
    const { rerender } = render(
      <button type="button">
        <BusyButtonContent
          busy={false}
          idle="Publish"
          busyLabel="Publishing…"
        />
      </button>,
    );
    expect(screen.getByRole("button", { name: "Publish" })).toBeInTheDocument();

    rerender(
      <button type="button">
        <BusyButtonContent busy={true} idle="Publish" busyLabel="Publishing…" />
      </button>,
    );
    expect(
      screen.getByRole("button", { name: "Publishing…" }),
    ).toBeInTheDocument();
  });

  it("shows ColdStartHint only after delayMs when active", () => {
    vi.useFakeTimers();
    const { rerender } = render(<ColdStartHint active={true} delayMs={2400} />);

    expect(screen.queryByText(/Waking up server/)).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(2400);
    });
    expect(screen.getByText(/Waking up server/)).toBeInTheDocument();

    rerender(<ColdStartHint active={false} delayMs={2400} />);
    expect(screen.queryByText(/Waking up server/)).not.toBeInTheDocument();
  });

  it("renders all page skeletons with aria-busy", () => {
    const { container } = render(
      <>
        <DashboardSkeleton />
        <CanvasSkeleton />
        <OnboardingSkeleton />
        <WallSkeleton />
        <ArticleSkeleton />
      </>,
    );
    const busyRegions = container.querySelectorAll('[aria-busy="true"]');
    expect(busyRegions.length).toBe(5);
  });

  it("shows a 'Something went wrong' toast and retries automatically on gateway timeout", async () => {
    vi.useFakeTimers();
    const errorSpy = vi.spyOn(toast, "error").mockImplementation(() => "id");
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(null, { status: 504 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), { status: 200 }),
      );

    const pending = fetchWithRetryToast(
      "/api/me/posts",
      {},
      { baseDelayMs: 500 },
    );
    await vi.advanceTimersByTimeAsync(500);
    const response = await pending;

    expect(response.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining("Something went wrong"),
      expect.any(Object),
    );

    fetchSpy.mockRestore();
    errorSpy.mockRestore();
  });

  it("renders BackendWakeupFallback and schedules automatic router.refresh retries", () => {
    vi.useFakeTimers();
    refreshMock.mockClear();
    render(<BackendWakeupFallback title="Posts are unavailable" />);

    expect(
      screen.getByRole("heading", { name: "Posts are unavailable" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Waking up server/)).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(2_500);
    });
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });
});
