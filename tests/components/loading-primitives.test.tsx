// @vitest-environment jsdom
import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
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
});
