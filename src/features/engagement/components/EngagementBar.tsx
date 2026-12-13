"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { engagementApi, type Engagement } from "../api/client";
import { useAuthGate } from "../state/auth-gate";
import { useCommentCount } from "../state/comment-count";
import { useLike } from "../state/useLike";
import { useViewer } from "../state/ViewerProvider";
import { MessageCircle } from "lucide-react";
import { Skeleton } from "@/shared/ui/loading/LoadingPrimitives";
import { readershipApi, type Readership } from "@/features/readership/api";
import { exactCount } from "@/features/readership/format";
import { authorRefreshSeconds } from "@/features/readership/tracking";
import { BookmarkButton } from "./BookmarkButton";
import { BurstHeartLike } from "./BurstHeartLike";
import { LikersButton } from "./LikersButton";
import { LikersDialog } from "./LikersDialog";
import styles from "./engagement.module.css";

/**
 * The row of engagement controls beneath an article. Viewer state (liked, saved) loads
 * client-side from the BFF so the article itself stays free of per-reader data.
 */
export function EngagementBar({ postId }: { postId: string }) {
  const { status, viewer } = useViewer();
  const { openGate } = useAuthGate();
  const [engagement, setEngagement] = useState<Engagement | null>(null);
  const { count: commentCount, setCount } = useCommentCount();
  // A failed load falls back to zeros rather than a placeholder that never goes away.
  const [loadFailed, setLoadFailed] = useState(false);
  const [readership, setReadership] = useState<Readership | null>(null);
  const [likersOpen, setLikersOpen] = useState(false);
  const [likersTotal, setLikersTotal] = useState<number | null>(null);
  const showTotal = useCallback((total: number) => setLikersTotal(total), []);
  const isAuthor = engagement?.viewer?.isAuthor ?? false;
  // The author sees a different heart from a reader, and every count is unknown until this
  // arrives, so show placeholders rather than a wrong control or a false "0".
  const loading = !engagement && !loadFailed;
  const server = useMemo(
    () =>
      engagement && {
        liked: engagement.viewer?.liked ?? false,
        count: engagement.likeCount,
      },
    [engagement],
  );
  const like = useLike({
    server,
    send: (liked) =>
      liked ? engagementApi.like(postId) : engagementApi.unlike(postId),
  });

  useEffect(() => {
    if (status !== "ready") return;
    const controller = new AbortController();
    engagementApi
      .engagement(postId, controller.signal)
      .then((loaded) => {
        setEngagement(loaded);
        setLoadFailed(false);
        setCount(loaded.commentCount);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadFailed(true);
      });
    return () => controller.abort();
  }, [postId, status, viewer, setCount]);

  // Reads are the author's alone; the backend answers without them for anyone else. The numbers
  // are fetched on load, again whenever the tab comes back into view, and once a minute while it
  // stays in view, so an open author tab follows along without a reload.
  useEffect(() => {
    if (!isAuthor) return;
    let controller = new AbortController();
    const load = () => {
      controller.abort();
      controller = new AbortController();
      readershipApi
        .counts(postId, controller.signal)
        .then(setReadership)
        .catch(() => undefined);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") load();
    };
    load();
    const timer = window.setInterval(onVisible, authorRefreshSeconds * 1000);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [postId, isAuthor]);

  return (
    <section
      className={styles.bar}
      role="group"
      aria-label="Article engagement"
      data-ready={engagement ? "true" : "false"}
      aria-busy={loading || undefined}
    >
      {loading ? (
        <Skeleton width={68} height={34} radius="999px" />
      ) : isAuthor ? (
        <LikersButton
          count={likersTotal ?? engagement?.likeCount ?? 0}
          onOpen={() => setLikersOpen(true)}
        />
      ) : (
        <BurstHeartLike
          label="Like this article"
          checked={like.liked}
          count={like.count}
          guest={!viewer}
          disabled={status === "loading"}
          onGuest={() => {
            if (status === "ready") openGate("like");
          }}
          onChange={like.toggle}
        />
      )}
      <BookmarkButton
        postId={postId}
        saved={engagement?.viewer?.bookmarked ?? false}
        disabled={loading}
      />
      <a className={styles.commentLink} href="#comments">
        <MessageCircle size={18} aria-hidden="true" />
        {loading ? (
          <Skeleton width={14} height={12} />
        ) : (
          <span aria-hidden="true">{commentCount ?? 0}</span>
        )}
        <span className={styles.visuallyHidden}>
          {loading
            ? "Comments, jump to comments"
            : `${commentCount ?? 0} ${commentCount === 1 ? "comment" : "comments"}, jump to comments`}
        </span>
      </a>
      {isAuthor && readership && typeof readership.reads === "number" && (
        <p
          className={styles.reach}
          aria-label={`${readership.uniqueViews} unique ${readership.uniqueViews === 1 ? "view" : "views"}, ${readership.reads} ${readership.reads === 1 ? "read" : "reads"}. Only you can see this.`}
          title="Only you can see this"
        >
          <span aria-hidden="true">
            <b>{exactCount(readership.uniqueViews)}</b>{" "}
            {readership.uniqueViews === 1 ? "view" : "views"} ·{" "}
            <b>{exactCount(readership.reads)}</b>{" "}
            {readership.reads === 1 ? "read" : "reads"}
          </span>
        </p>
      )}
      {likersOpen && (
        <LikersDialog
          postId={postId}
          onClose={() => setLikersOpen(false)}
          onTotal={showTotal}
        />
      )}
    </section>
  );
}
