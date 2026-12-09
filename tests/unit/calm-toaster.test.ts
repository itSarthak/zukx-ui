import { expect, it, vi } from "vitest";
import { createCalmToaster } from "@/features/engagement/state/calm-toaster";

function world(
  options: { minGapMs?: number; idleMs?: number; perMinute?: number } = {},
) {
  let clock = 1_000_000;
  let pending: { run: () => void; at: number } | null = null;
  const show = vi.fn();
  const toaster = createCalmToaster({
    show,
    now: () => clock,
    setTimer: (run, ms) => (pending = { run, at: clock + ms }),
    clearTimer: () => (pending = null),
    ...options,
  });
  return {
    show,
    toaster,
    advance(ms: number) {
      clock += ms;
      while (pending && pending.at <= clock) {
        const due = pending;
        pending = null;
        due.run();
      }
    },
    get waiting() {
      return pending !== null;
    },
  };
}

it("shows the first heads-up immediately", () => {
  const w = world();
  w.toaster.push("Mira commented on “Quiet Tools”");
  expect(w.show).toHaveBeenCalledWith("Mira commented on “Quiet Tools”");
});

it("holds events inside the gap and merges them into one summary", () => {
  const w = world();
  w.toaster.push("first");
  w.advance(1_000);
  w.toaster.push("a");
  w.toaster.push("b", 3);
  expect(w.show).toHaveBeenCalledTimes(1);
  w.advance(4_000);
  expect(w.show).toHaveBeenCalledTimes(2);
  expect(w.show).toHaveBeenLastCalledWith("4 new updates on your articles");
});

it("shows a single held event as itself, not as a summary", () => {
  const w = world();
  w.toaster.push("first");
  w.advance(1_000);
  w.toaster.push("only one");
  w.advance(4_000);
  expect(w.show).toHaveBeenLastCalledWith("only one");
});

it("waits for three quiet seconds after the last key before showing", () => {
  const w = world();
  w.toaster.typing();
  w.toaster.push("held");
  expect(w.show).not.toHaveBeenCalled();
  w.advance(2_000);
  w.toaster.typing();
  w.advance(2_999);
  expect(w.show).not.toHaveBeenCalled();
  w.advance(1);
  expect(w.show).toHaveBeenCalledWith("held");
});

it("shows at most three toasts in a rolling minute and drops the rest", () => {
  const w = world();
  for (let i = 0; i < 6; i++) {
    w.toaster.push(`event ${i}`);
    w.advance(5_000);
  }
  expect(w.show).toHaveBeenCalledTimes(3);
  w.advance(60_000);
  w.toaster.push("later");
  expect(w.show).toHaveBeenCalledTimes(4);
});

it("shows nothing after it is stopped", () => {
  const w = world();
  w.toaster.push("first");
  w.advance(1_000);
  w.toaster.push("held");
  w.toaster.stop();
  w.advance(10_000);
  w.toaster.push("late");
  expect(w.show).toHaveBeenCalledTimes(1);
});
