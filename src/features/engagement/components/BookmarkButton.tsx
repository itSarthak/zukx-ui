"use client";

import { useMemo } from "react";
import { Bookmark } from "lucide-react";
import { toast } from "sonner";
import { EngagementApiError, engagementApi } from "../api/client";
import { useAuthGate } from "../state/auth-gate";
import { useLike } from "../state/useLike";
import { useViewer } from "../state/ViewerProvider";
import styles from "./engagement.module.css";

function failureMessage(error: unknown): string {
  if (error instanceof EngagementApiError && error.status === 429) {
    return "You're saving too quickly. Wait a moment and try again.";
  }
  if (error instanceof EngagementApiError && error.status === 404) {
    return "This article is no longer available.";
  }
  return "We couldn't update your bookmark. Check your connection and try again.";
}

/**
 * Save for later. Optimistic like the heart, but private and count-free. A guest is asked to
 * sign in rather than saved anything.
 */
export function BookmarkButton({
  postId,
  saved,
  disabled = false,
}: {
  postId: string;
  saved: boolean;
  disabled?: boolean;
}) {
  const { status: viewerStatus, viewer } = useViewer();
  const { openGate } = useAuthGate();
  const server = useMemo(() => ({ liked: saved, count: 0 }), [saved]);
  const state = useLike({
    server,
    failureMessage,
    send: async (next) => {
      const reply = next
        ? await engagementApi.bookmark(postId)
        : await engagementApi.unbookmark(postId);
      const bookmarked = reply.bookmarked === true;
      toast(
        bookmarked ? "Saved to your bookmarks" : "Removed from your bookmarks",
      );
      return { liked: bookmarked, likeCount: 0 };
    },
  });

  return (
    <button
      type="button"
      className={styles.bookmark}
      data-saved={state.liked || undefined}
      aria-pressed={state.liked}
      aria-label="Save for later"
      disabled={disabled || viewerStatus === "loading"}
      onClick={() => {
        if (viewerStatus !== "ready") return;
        if (!viewer) return openGate("bookmark");
        state.toggle();
      }}
    >
      <Bookmark size={18} aria-hidden="true" />
      <span>{state.liked ? "Saved" : "Save"}</span>
    </button>
  );
}
