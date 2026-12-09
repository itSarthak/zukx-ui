"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { engagementApi, type CommentContext } from "../api/client";

const PATTERN = /^#comment-([A-Za-z0-9-]{1,64})$/;

function subscribe(callback: () => void) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}
const hash = () => window.location.hash;
const serverHash = () => "";

/** The comment id named by `#comment-<id>` in the URL, or null. */
export function useCommentHash(): string | null {
  const value = useSyncExternalStore(subscribe, hash, serverHash);
  return PATTERN.exec(value)?.[1] ?? null;
}

export type DeepLinkStatus = "idle" | "missing" | "done";

/**
 * Resolves `#comment-<id>` links. It asks the server for the path from the root to the
 * comment, hands that path to `reveal` so the section can load and expand every level, and
 * reports whether the comment could be shown. `enabled` holds the lookup until the first
 * page of comments has loaded.
 */
export function useCommentDeepLink(options: {
  postId: string;
  enabled: boolean;
  reveal: (context: CommentContext) => Promise<void>;
}): { targetId: string | null; status: DeepLinkStatus } {
  const { postId, enabled, reveal } = options;
  const id = useCommentHash();
  const [result, setResult] = useState<{ id: string; status: DeepLinkStatus }>({
    id: "",
    status: "idle",
  });
  const revealRef = useRef(reveal);
  useEffect(() => {
    revealRef.current = reveal;
  });

  useEffect(() => {
    if (!id || !enabled) return;
    const controller = new AbortController();
    engagementApi
      .commentContext(postId, id, controller.signal)
      .then(async (context) => {
        await revealRef.current(context);
        if (!controller.signal.aborted) setResult({ id, status: "done" });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ id, status: "missing" });
      });
    return () => controller.abort();
  }, [id, postId, enabled]);

  return {
    targetId: id,
    status: id && result.id === id ? result.status : "idle",
  };
}
