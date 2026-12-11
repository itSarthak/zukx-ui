"use client";

import { useEffect, useRef, useState } from "react";
import {
  EngagementApiError,
  engagementApi,
  type CommentItem,
} from "../api/client";
import {
  COMMENT_LIMIT,
  clampToCodePoints,
  countCodePoints,
  isBlank,
} from "../comment-text";
import { useAuthGate } from "../state/auth-gate";
import { useViewer } from "../state/ViewerProvider";
import { EmojiButton } from "./EmojiButton";
import styles from "./comments.module.css";

type Status = "idle" | "sending" | "failed";

function failureMessage(error: unknown): string {
  if (error instanceof EngagementApiError) {
    if (error.status === 429) {
      return error.retryAfter
        ? `You're commenting too quickly. Wait ${error.retryAfter} seconds and try again.`
        : "You're commenting too quickly. Wait a moment and try again.";
    }
    if (error.status === 404) return "This article is no longer available.";
    if (error.status === 422) return "Check your comment and try again.";
  }
  return "We couldn't post your comment. Your text is still here, so you can retry.";
}

/**
 * Posts a root comment or a reply. The client generates the comment id, so a retry after a
 * failure replays the same request safely; editing the text starts a new request.
 */
export function CommentComposer({
  postId,
  parentId,
  replyingTo,
  onPosted,
  onCancel,
  autoFocus = false,
}: {
  postId: string;
  parentId?: string;
  /** The comment being answered; shown when the reply box is docked on phones. */
  replyingTo?: { name: string; body: string };
  onPosted: (comment: CommentItem) => void;
  onCancel?: () => void;
  autoFocus?: boolean;
}) {
  const { status: viewerStatus, viewer } = useViewer();
  const { openGate } = useAuthGate();
  const [text, setText] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");
  const area = useRef<HTMLTextAreaElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const attempt = useRef<{ id: string; body: string } | null>(null);
  const reply = parentId !== undefined;
  const length = countCodePoints(text);

  // The docked reply box sits at the bottom of the screen; lift it above the on-screen
  // keyboard on browsers that overlay it instead of resizing the page (iOS Safari).
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!reply || !viewport) return;
    const sync = () => {
      const offset = window.innerHeight - viewport.height - viewport.offsetTop;
      form.current?.style.setProperty(
        "--keyboard-offset",
        `${Math.max(0, Math.round(offset))}px`,
      );
    };
    sync();
    viewport.addEventListener("resize", sync);
    viewport.addEventListener("scroll", sync);
    return () => {
      viewport.removeEventListener("resize", sync);
      viewport.removeEventListener("scroll", sync);
    };
  }, [reply]);

  function insert(emoji: string) {
    const element = area.current;
    const start = element?.selectionStart ?? text.length;
    const end = element?.selectionEnd ?? text.length;
    const next = clampToCodePoints(
      text.slice(0, start) + emoji + text.slice(end),
    );
    setText(next);
    const caret = Math.min(start + emoji.length, next.length);
    requestAnimationFrame(() => {
      element?.focus();
      element?.setSelectionRange(caret, caret);
    });
  }

  async function submit() {
    if (viewerStatus !== "ready") return;
    if (!viewer) return openGate("comment");
    if (isBlank(text) || status === "sending") return;
    const body = text;
    if (attempt.current?.body !== body) {
      attempt.current = { id: crypto.randomUUID(), body };
    }
    setStatus("sending");
    setError("");
    try {
      const posted = await engagementApi.createComment(postId, {
        id: attempt.current.id,
        ...(parentId ? { parentId } : {}),
        body,
      });
      attempt.current = null;
      setText("");
      setStatus("idle");
      onPosted(posted);
    } catch (failure) {
      setStatus("failed");
      setError(failureMessage(failure));
    }
  }

  const label =
    status === "sending"
      ? "Sending…"
      : status === "failed"
        ? "Retry"
        : reply
          ? "Reply"
          : "Post comment";

  return (
    <form
      ref={form}
      className={styles.composer}
      data-reply={reply || undefined}
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      {replyingTo && (
        <div className={styles.context}>
          <span>
            Replying to <strong>{replyingTo.name}</strong>
          </span>
          <span className={styles.quote}>{replyingTo.body}</span>
        </div>
      )}
      <textarea
        ref={area}
        className={styles.textarea}
        aria-label={reply ? "Write a reply" : "Write a comment"}
        placeholder={reply ? "Write a reply…" : "Join the conversation…"}
        rows={reply ? 2 : 3}
        value={text}
        autoFocus={autoFocus}
        readOnly={!viewer}
        disabled={status === "sending"}
        onFocus={() => {
          if (viewerStatus === "ready" && !viewer) openGate("comment");
        }}
        onClick={() => {
          if (viewerStatus === "ready" && !viewer) openGate("comment");
        }}
        onChange={(event) => {
          setText(clampToCodePoints(event.target.value));
          if (status === "failed") setError("");
        }}
      />
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <div className={styles.composerBar}>
        <EmojiButton
          onPick={insert}
          disabled={!viewer || status === "sending"}
        />
        <span
          className={styles.counter}
          data-near-limit={length > COMMENT_LIMIT * 0.9 || undefined}
        >
          {length} / {COMMENT_LIMIT}
        </span>
        {onCancel && (
          <button type="button" className={styles.quiet} onClick={onCancel}>
            Cancel
          </button>
        )}
        <button
          type="submit"
          className={styles.primary}
          disabled={!!viewer && (isBlank(text) || status === "sending")}
        >
          {label}
        </button>
      </div>
    </form>
  );
}
