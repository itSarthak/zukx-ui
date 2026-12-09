import { expect, it, vi } from "vitest";
import { createLikeReconciler } from "@/features/engagement/state/like-reconciliation";

type Reply = { liked: boolean; likeCount: number };

function deferred() {
  let resolve!: (value: Reply) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<Reply>((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  return { promise, resolve, reject };
}

function setup(initial = { liked: false, count: 3 }) {
  const pending: ReturnType<typeof deferred>[] = [];
  const sent: boolean[] = [];
  let inFlight = 0;
  let peak = 0;
  const send = vi.fn((liked: boolean) => {
    sent.push(liked);
    inFlight++;
    peak = Math.max(peak, inFlight);
    const next = deferred();
    pending.push(next);
    return next.promise.finally(() => {
      inFlight--;
    });
  });
  const changes: { liked: boolean; count: number }[] = [];
  const onError = vi.fn();
  const reconciler = createLikeReconciler({
    initial,
    send,
    onChange: (state) => changes.push(state),
    onError,
  });
  return { reconciler, pending, sent, changes, onError, peak: () => peak };
}

const flush = () => new Promise((done) => setTimeout(done, 0));

it("updates optimistically and settles on the server count", async () => {
  const { reconciler, pending, sent } = setup();
  reconciler.toggle();
  expect(reconciler.state).toEqual({ liked: true, count: 4 });
  expect(sent).toEqual([true]);
  pending[0].resolve({ liked: true, likeCount: 7 });
  await flush();
  expect(reconciler.state).toEqual({ liked: true, count: 7 });
});

it("coalesces rapid toggles to the last intent with one request in flight", async () => {
  const { reconciler, pending, sent, peak } = setup();
  reconciler.toggle(); // like -> request 1 starts
  reconciler.toggle(); // unlike (queued)
  reconciler.toggle(); // like (queued, same as in flight)
  reconciler.toggle(); // unlike
  reconciler.toggle(); // like
  expect(sent).toEqual([true]);
  expect(reconciler.state.liked).toBe(true);

  pending[0].resolve({ liked: true, likeCount: 4 });
  await flush();
  // Desired state still equals what was sent, so nothing more is requested.
  expect(sent).toEqual([true]);
  expect(peak()).toBe(1);
  expect(reconciler.state).toEqual({ liked: true, count: 4 });
});

it("sends one follow-up when the last intent differs from the request in flight", async () => {
  const { reconciler, pending, sent, peak } = setup();
  reconciler.toggle(); // like
  reconciler.toggle(); // unlike
  pending[0].resolve({ liked: true, likeCount: 4 });
  await flush();
  expect(sent).toEqual([true, false]);
  pending[1].resolve({ liked: false, likeCount: 3 });
  await flush();
  expect(reconciler.state).toEqual({ liked: false, count: 3 });
  expect(peak()).toBe(1);
});

it("reverts to the last confirmed state and reports a failed request", async () => {
  const { reconciler, pending, onError } = setup({ liked: true, count: 9 });
  reconciler.toggle();
  expect(reconciler.state).toEqual({ liked: false, count: 8 });
  const failure = new Error("offline");
  pending[0].reject(failure);
  await flush();
  expect(reconciler.state).toEqual({ liked: true, count: 9 });
  expect(onError).toHaveBeenCalledWith(failure);
});

it("keeps a confirmed change when a later follow-up fails", async () => {
  const { reconciler, pending, onError } = setup();
  reconciler.toggle();
  reconciler.toggle();
  pending[0].resolve({ liked: true, likeCount: 4 });
  await flush();
  pending[1].reject(new Error("offline"));
  await flush();
  expect(reconciler.state).toEqual({ liked: true, count: 4 });
  expect(onError).toHaveBeenCalledTimes(1);
});

it("never lets the optimistic count go below zero", () => {
  const { reconciler } = setup({ liked: true, count: 0 });
  reconciler.toggle();
  expect(reconciler.state.count).toBe(0);
});

it("adopts the server's answer instead of retrying when a reply disagrees with the request", async () => {
  const { reconciler, pending } = setup({ liked: false, count: 3 });
  reconciler.toggle();
  expect(pending).toHaveLength(1);
  pending[0].resolve({ liked: false, likeCount: 3 });
  await flush();
  await flush();
  expect(pending).toHaveLength(1);
  expect(reconciler.state).toEqual({ liked: false, count: 3 });
});
