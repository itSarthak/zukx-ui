"use client";

import { type ReactNode, useMemo } from "react";
import type { CommentItem } from "../api/client";
import { engagementApi } from "../api/client";
import { relativeTime } from "../comment-time";
import { useAuthGate } from "../state/auth-gate";
import { useLike } from "../state/useLike";
import { useViewer } from "../state/ViewerProvider";
import { BurstHeartLike } from "./BurstHeartLike";
import { CommentComposer } from "./CommentComposer";
import { ProfileAvatar } from "./ProfileAvatar";
import styles from "./comments.module.css";

export type NodeProps = {
  postId: string;
  comment: CommentItem;
  /** 0 for a top-level comment; deeper threads stop indenting further (see comments.module.css). */
  depth?: number;
  /** Name of the parent's author, shown where indentation no longer shows who is answered. */
  replyingTo?: string;
  expanded: boolean;
  repliesStatus: "idle" | "loading" | "ready" | "error";
  replying: boolean;
  confirmingDelete: boolean;
  arrived: boolean;
  onToggleReplies: () => void;
  onReply: () => void;
  onCancelReply: () => void;
  onReplyPosted: (reply: CommentItem) => void;
  onAskDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
  /** Updates the parent tree item after a comment like succeeds so re-renders stay in sync. */
  onLiked?: (id: string, liked: boolean, likeCount: number) => void;
  /** The loaded replies, rendered inside the thread. */
  children?: ReactNode;
};

function Avatar({
  name,
  tone,
  assetId,
  seed,
  removed,
}: {
  name: string;
  tone: number;
  assetId?: string;
  seed?: number;
  removed?: boolean;
}) {
  if (removed) {
    return (
      <span className={styles.avatar} aria-hidden="true">
        ×
      </span>
    );
  }
  return (
    <ProfileAvatar
      className={styles.avatar}
      name={name}
      tone={tone}
      assetId={assetId}
      seed={seed}
      size={36}
    />
  );
}

function CommentLike({
  postId,
  comment,
  onLiked,
}: {
  postId: string;
  comment: CommentItem;
  onLiked?: (id: string, liked: boolean, likeCount: number) => void;
}) {
  const { status: viewerStatus, viewer } = useViewer();
  const { openGate } = useAuthGate();
  const liked = comment.viewer?.liked ?? false;
  const count = comment.likeCount ?? 0;
  const server = useMemo(() => ({ liked, count }), [liked, count]);
  const like = useLike({
    server,
    send: async (nextLiked) => {
      const result = nextLiked
        ? await engagementApi.likeComment(postId, comment.id)
        : await engagementApi.unlikeComment(postId, comment.id);
      onLiked?.(comment.id, result.liked, result.likeCount);
      return result;
    },
  });
  return (
    <BurstHeartLike
      compact
      label="Like this comment"
      checked={like.liked}
      count={like.count}
      guest={!viewer}
      disabled={viewerStatus === "loading"}
      onGuest={() => {
        if (viewerStatus === "ready") openGate("like");
      }}
      onChange={like.toggle}
    />
  );
}

/** One comment: avatar, meta, body, actions, and the slot for its replies. */
export function CommentNode(props: NodeProps) {
  const { comment, postId } = props;
  const { status: viewerStatus, viewer } = useViewer();
  const { openGate } = useAuthGate();
  const repliesLabel = `${comment.replyCount} ${comment.replyCount === 1 ? "reply" : "replies"}`;

  return (
    <div className={styles.thread}>
      <article
        id={`comment-${comment.id}`}
        className={styles.node}
        data-removed={comment.removed || undefined}
        data-outline-arrived={props.arrived ? "true" : undefined}
      >
        <Avatar
          name={comment.author.displayName}
          tone={comment.author.avatarTone}
          assetId={comment.author.avatarAssetId}
          seed={comment.author.avatarSeed}
          removed={comment.removed}
        />
        <div className={styles.content}>
          {comment.removed ? (
            <>
              <header className={styles.meta}>
                <strong className={styles.name}>[deleted]</strong>
                <time dateTime={comment.createdAt} className={styles.time}>
                  {relativeTime(comment.createdAt)}
                </time>
              </header>
              <p className={styles.placeholder}>Comment deleted by author</p>
            </>
          ) : (
            <>
              <header className={styles.meta}>
                <strong className={styles.name}>
                  {comment.author.displayName}
                </strong>
                {comment.author.isArticleAuthor && (
                  <span className={styles.badge}>Author</span>
                )}
                <time dateTime={comment.createdAt} className={styles.time}>
                  {relativeTime(comment.createdAt)}
                </time>
              </header>
              {props.replyingTo && (
                <p className={styles.replyingTo}>
                  Replying to {props.replyingTo}
                </p>
              )}
              <p className={styles.body}>{comment.body}</p>
            </>
          )}
          <div className={styles.actions}>
            {!comment.removed && (
              <CommentLike
                postId={postId}
                comment={comment}
                onLiked={props.onLiked}
              />
            )}
            {!comment.removed && (
              <button
                type="button"
                className={styles.action}
                disabled={viewerStatus === "loading"}
                onClick={() => {
                  if (viewerStatus !== "ready") return;
                  if (viewer) props.onReply();
                  else openGate("comment");
                }}
              >
                Reply
              </button>
            )}
            {comment.replyCount > 0 && (
              <button
                type="button"
                className={styles.action}
                aria-expanded={props.expanded}
                onClick={props.onToggleReplies}
              >
                {props.expanded
                  ? `Hide ${repliesLabel}`
                  : `Show ${repliesLabel}`}
              </button>
            )}
            {!comment.removed &&
              comment.viewer?.isOwner &&
              !props.confirmingDelete && (
                <button
                  type="button"
                  className={styles.action}
                  onClick={props.onAskDelete}
                >
                  Delete
                </button>
              )}
          </div>
          {props.confirmingDelete && (
            <div
              className={styles.confirm}
              role="group"
              aria-label="Confirm delete"
            >
              <span>Delete this comment?</span>
              <button
                type="button"
                className={styles.danger}
                onClick={props.onConfirmDelete}
              >
                Yes, delete
              </button>
              <button
                type="button"
                className={styles.quiet}
                onClick={props.onCancelDelete}
              >
                Cancel
              </button>
            </div>
          )}
          {!comment.removed && props.replying && (
            <CommentComposer
              postId={postId}
              parentId={comment.id}
              replyingTo={{
                name: comment.author.displayName,
                body: comment.body ?? "",
              }}
              autoFocus
              onPosted={props.onReplyPosted}
              onCancel={props.onCancelReply}
            />
          )}
        </div>
      </article>
      {props.expanded && (
        <div
          className={styles.replies}
          data-depth={Math.min(props.depth ?? 0, 3)}
        >
          <button
            type="button"
            className={styles.line}
            aria-label="Collapse thread"
            onClick={props.onToggleReplies}
          />
          <div className={styles.repliesBody}>
            {props.repliesStatus === "loading" && (
              <p className={styles.status} role="status">
                Loading replies…
              </p>
            )}
            {props.repliesStatus === "error" && (
              <p className={styles.error} role="alert">
                We couldn&apos;t load replies.
              </p>
            )}
            {props.children}
          </div>
        </div>
      )}
    </div>
  );
}
