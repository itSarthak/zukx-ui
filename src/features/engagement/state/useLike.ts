"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { EngagementApiError } from "../api/client";
import { createLikeReconciler, type LikeState } from "./like-reconciliation";

type Reply = { liked: boolean; likeCount: number };

/** Friendly copy for a failed like or unlike. */
export function likeFailureMessage(error: unknown): string {
  if (error instanceof EngagementApiError && error.status === 429) {
    return "You're liking too quickly. Wait a moment and try again.";
  }
  if (error instanceof EngagementApiError && error.status === 403) {
    return "You can't like your own article.";
  }
  if (error instanceof EngagementApiError && error.status === 404) {
    return "This article is no longer available.";
  }
  return "We couldn't update your like. Check your connection and try again.";
}

/**
 * Optimistic like state for one target (an article or a comment). `server` is the last value
 * loaded from the BFF; the hook adopts it whenever it changes and nothing is in flight.
 */
export function useLike(options: {
  server: LikeState | null;
  send: (liked: boolean) => Promise<Reply>;
  /** Overrides the error toast, e.g. for bookmarks. */
  failureMessage?: (error: unknown) => string;
}) {
  const [state, setState] = useState<LikeState>(
    options.server ?? { liked: false, count: 0 },
  );
  const [reconciler] = useState(() =>
    createLikeReconciler({
      initial: options.server ?? { liked: false, count: 0 },
      send: options.send,
      onChange: setState,
      onError: (error) =>
        toast.error((options.failureMessage ?? likeFailureMessage)(error)),
    }),
  );

  const { server, send } = options;
  useEffect(() => {
    reconciler.setSend(send);
  }, [reconciler, send]);
  useEffect(() => {
    if (server) reconciler.reset(server);
  }, [reconciler, server]);

  return { ...state, toggle: () => reconciler.toggle() };
}
