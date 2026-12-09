// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { BurstHeartLike } from "@/features/engagement/components/BurstHeartLike";
import { EngagementBar } from "@/features/engagement/components/EngagementBar";
import { ViewerProvider } from "@/features/engagement/state/ViewerProvider";
import { AuthGateProvider } from "@/features/engagement/state/auth-gate";

const postId = "4d7c386b-809c-440b-b3e4-b45b793d50ae";

function reducedMotion(reduce: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockImplementation((query: string) => ({
      matches: reduce && query.includes("prefers-reduced-motion: reduce"),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

beforeEach(() => {
  reducedMotion(false);
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
});
afterEach(() => vi.unstubAllGlobals());

function Harness({ start = false }: { start?: boolean }) {
  const [checked, setChecked] = useState(start);
  return (
    <BurstHeartLike
      label="Like this article"
      checked={checked}
      count={checked ? 4 : 3}
      onChange={setChecked}
    />
  );
}

it("is a native checkbox inside a label with the count beside it", () => {
  render(<Harness />);
  const box = screen.getByRole("checkbox", { name: /like this article/i });
  expect(box.tagName).toBe("INPUT");
  expect(box).toHaveAttribute("type", "checkbox");
  expect(box.closest("label")).not.toBeNull();
  expect(box.closest("label")).toHaveTextContent("3");
  expect(box).not.toBeChecked();
  fireEvent.click(box);
  expect(box).toBeChecked();
  expect(box.closest("label")).toHaveTextContent("4");
});

it("bursts only on the unchecked to checked transition", () => {
  render(<Harness />);
  const box = screen.getByRole("checkbox");
  const control = box.closest("label")!;
  expect(control).not.toHaveAttribute("data-burst");
  fireEvent.click(box);
  expect(control).toHaveAttribute("data-burst", "true");
  fireEvent.click(box);
  expect(control).not.toHaveAttribute("data-burst");
});

it("does not burst on first render of an already liked article", () => {
  render(<Harness start />);
  expect(screen.getByRole("checkbox").closest("label")).not.toHaveAttribute(
    "data-burst",
  );
});

it("never bursts when the reader prefers reduced motion", () => {
  reducedMotion(true);
  render(<Harness />);
  fireEvent.click(screen.getByRole("checkbox"));
  expect(screen.getByRole("checkbox")).toBeChecked();
  expect(screen.getByRole("checkbox").closest("label")).not.toHaveAttribute(
    "data-burst",
  );
});

it("renders the count with tabular numerals and keeps all motion behind the motion media query", () => {
  const css = readFileSync(
    resolve(
      process.cwd(),
      "src/features/engagement/components/BurstHeartLike.module.css",
    ),
    "utf8",
  );
  expect(css).toMatch(/font-variant-numeric:\s*tabular-nums/);
  const outside = css.replace(
    /@media \(prefers-reduced-motion: no-preference\)\s*\{[\s\S]*?\n\}/g,
    "",
  );
  expect(outside).not.toMatch(/animation\s*:/);
});

it("hands a guest click to the gate and leaves the state unchanged", () => {
  const onChange = vi.fn();
  const onGuest = vi.fn();
  render(
    <BurstHeartLike
      label="Like this article"
      checked={false}
      count={3}
      guest
      onGuest={onGuest}
      onChange={onChange}
    />,
  );
  const box = screen.getByRole("checkbox");
  fireEvent.click(box);
  expect(onGuest).toHaveBeenCalledTimes(1);
  expect(onChange).not.toHaveBeenCalled();
  // The controlled value stays false. (jsdom re-toggles a prevented checkbox click, which real
  // browsers do not, so assert the rendered state instead of the DOM property.)
  expect(box.closest("label")).not.toHaveAttribute("data-burst");
  expect(box.closest("label")).toHaveTextContent("3");
});

function mountBar(options: { viewer: unknown; like: Response | Error }) {
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/api/auth/viewer"))
        return Promise.resolve(Response.json({ viewer: options.viewer }));
      if (url.endsWith("/engagement"))
        return Promise.resolve(
          Response.json({
            likeCount: 3,
            commentCount: 0,
            viewer: options.viewer ? { liked: false, bookmarked: false } : null,
          }),
        );
      if (url.endsWith("/like") && init?.method)
        return options.like instanceof Error
          ? Promise.reject(options.like)
          : Promise.resolve(options.like);
      return Promise.resolve(Response.json({}));
    }),
  );
  return render(
    <ViewerProvider>
      <AuthGateProvider>
        <EngagementBar postId={postId} />
      </AuthGateProvider>
    </ViewerProvider>,
  );
}

it("likes an article through the BFF and shows the confirmed count", async () => {
  mountBar({
    viewer: { displayName: "Ada", avatarTone: 1 },
    like: Response.json({ liked: true, likeCount: 4 }),
  });
  const box = await screen.findByRole("checkbox", { name: /like/i });
  await waitFor(() => expect(box.closest("label")).toHaveTextContent("3"));
  fireEvent.click(box);
  expect(box).toBeChecked();
  expect(box.closest("label")).toHaveTextContent("4");
  await waitFor(() =>
    expect(fetch).toHaveBeenCalledWith(
      "/api/posts/" + postId + "/like",
      expect.objectContaining({ method: "PUT" }),
    ),
  );
});

it("reverts the count and toasts when the like fails", async () => {
  mountBar({
    viewer: { displayName: "Ada", avatarTone: 1 },
    like: Response.json({ code: "RATE_LIMITED" }, { status: 429 }),
  });
  const box = await screen.findByRole("checkbox", { name: /like/i });
  await waitFor(() => expect(box.closest("label")).toHaveTextContent("3"));
  await act(async () => {
    fireEvent.click(box);
  });
  await waitFor(() => expect(box).not.toBeChecked());
  expect(box.closest("label")).toHaveTextContent("3");
  expect(await screen.findByText(/liking too quickly/i)).toBeInTheDocument();
});

it("opens the sign-in gate for a guest and does not call the like route", async () => {
  mountBar({ viewer: null, like: Response.json({}) });
  const box = await screen.findByRole("checkbox", { name: /like/i });
  await waitFor(() => expect(box.closest("label")).toHaveTextContent("3"));
  fireEvent.click(box);
  expect(await screen.findByRole("dialog")).toHaveAccessibleName(
    "Like this article?",
  );
  expect(box.closest("label")).toHaveTextContent("3");
  const likeCalls = vi
    .mocked(fetch)
    .mock.calls.filter(
      ([url, init]) => String(url).endsWith("/like") && init?.method,
    );
  expect(likeCalls).toHaveLength(0);
});
