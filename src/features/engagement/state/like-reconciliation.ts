export type LikeState = { liked: boolean; count: number };

type Reply = { liked: boolean; likeCount: number };

/**
 * Desired-state reconciliation for a like toggle (research D-08). The UI changes at once;
 * rapid taps coalesce to the last intent, at most one request is in flight, and a failure
 * rolls back to the last server-confirmed state.
 */
export function createLikeReconciler(options: {
  initial: LikeState;
  send: (liked: boolean) => Promise<Reply>;
  onChange?: (state: LikeState) => void;
  onError?: (error: unknown) => void;
}) {
  let send = options.send;
  let confirmed: LikeState = { ...options.initial };
  let state: LikeState = { ...options.initial };
  let desired = state.liked;
  let inFlight = false;

  const publish = (next: LikeState) => {
    state = next;
    options.onChange?.(state);
  };

  async function pump() {
    if (inFlight) return;
    inFlight = true;
    try {
      while (desired !== confirmed.liked) {
        const sending = desired;
        const reply = await send(sending);
        confirmed = { liked: reply.liked, count: reply.likeCount };
        if (confirmed.liked !== sending) {
          // The server did not do what was asked (another device, a lost race, a bad reply).
          // Believe it; re-sending the same request would only repeat the disagreement.
          desired = confirmed.liked;
          publish({ ...confirmed });
          break;
        }
        // Keep the user's latest intent visible while a newer request is still pending.
        publish(
          desired === confirmed.liked
            ? confirmed
            : {
                liked: desired,
                count: Math.max(0, confirmed.count + (desired ? 1 : -1)),
              },
        );
      }
    } catch (error) {
      desired = confirmed.liked;
      publish({ ...confirmed });
      options.onError?.(error);
    } finally {
      inFlight = false;
    }
  }

  return {
    get state(): LikeState {
      return state;
    },
    /** Flip the like and start reconciling in the background. */
    toggle() {
      desired = !desired;
      publish({
        liked: desired,
        count: Math.max(0, state.count + (desired ? 1 : -1)),
      });
      void pump();
    },
    /** Swap the transport, e.g. when the target changes between renders. */
    setSend(next: (liked: boolean) => Promise<Reply>) {
      send = next;
    },
    /** Adopt a fresh server value, e.g. after the viewer or article reloads. */
    reset(next: LikeState) {
      if (inFlight) return;
      if (
        confirmed.liked === next.liked &&
        confirmed.count === next.count &&
        state.liked === next.liked &&
        state.count === next.count
      ) {
        return;
      }
      confirmed = { ...next };
      desired = next.liked;
      publish({ ...next });
    },
  };
}
