"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  engagementApi,
  type CommentContext,
  type CommentItem,
  type CommentPage,
} from "../api/client";
import { useCommentCount } from "../state/comment-count";
import { useCommentDeepLink } from "../state/useCommentDeepLink";
import { CommentComposer } from "./CommentComposer";
import { CommentNode } from "./CommentNode";
import styles from "./comments.module.css";

const ROOT = "@roots";
const PAGE = 25;
const ARRIVAL_MS = 2000;
/** From this depth the thread stops indenting on phones, so each reply names its parent. */
const FLAT_DEPTH = 3;

type Status = "idle" | "loading" | "ready" | "error";
type Branch = {
  ids: string[];
  cursor: string | null;
  status: Status;
  /** True when the list starts mid-way (a deep link jumped into it). */
  partial: boolean;
  more: boolean;
  /** Top-level comments posted this visit; shown above the chronological list. */
  fresh?: string[];
};
type Tree = {
  items: Record<string, CommentItem>;
  branches: Record<string, Branch>;
  expanded: Record<string, true>;
};

const empty: Branch = {
  ids: [],
  cursor: null,
  status: "idle",
  partial: false,
  more: false,
};
const keyOf = (parent: string | null) => parent ?? ROOT;

function order(items: Record<string, CommentItem>, ids: string[]) {
  return [...new Set(ids)].sort((a, b) => {
    const left = items[a];
    const right = items[b];
    const lMs = Date.parse(left.createdAt);
    const rMs = Date.parse(right.createdAt);
    if (!Number.isNaN(lMs) && !Number.isNaN(rMs) && lMs !== rMs) {
      return lMs - rMs;
    }
    return left.createdAt === right.createdAt
      ? a.localeCompare(b)
      : left.createdAt.localeCompare(right.createdAt);
  });
}

function withItems(tree: Tree, list: CommentItem[]) {
  const items = { ...tree.items };
  for (const item of list) items[item.id] = item;
  return items;
}

function descendantsOf(tree: Tree, key: string): string[] {
  const result: string[] = [];
  for (const id of tree.branches[key]?.ids ?? []) {
    result.push(id, ...descendantsOf(tree, id));
  }
  return result;
}

/** The article's comment thread: roots, lazily loaded replies, composing, deleting, deep links. */
export function CommentSection({ postId }: { postId: string }) {
  const [tree, setTree] = useState<Tree>({
    items: {},
    branches: {},
    expanded: {},
  });
  const [replying, setReplying] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [arrivedId, setArrivedId] = useState<string | null>(null);
  const { count, adjust } = useCommentCount();
  const treeRef = useRef(tree);
  useEffect(() => {
    treeRef.current = tree;
  });

  const applyPage = useCallback(
    (
      parent: string | null,
      page: CommentPage,
      options: { restart?: boolean } = {},
    ) => {
      const key = keyOf(parent);
      setTree((current) => {
        const items = withItems(current, page.items);
        const previous = options.restart
          ? empty
          : (current.branches[key] ?? empty);
        return {
          ...current,
          items,
          branches: {
            ...current.branches,
            [key]: {
              ids: order(items, [
                ...previous.ids,
                ...page.items.map((i) => i.id),
              ]),
              cursor: page.nextCursor,
              status: "ready",
              partial: options.restart ? false : previous.partial,
              more: page.nextCursor !== null,
              fresh: previous.fresh,
            },
          },
        };
      });
    },
    [],
  );

  const applyFailure = useCallback((parent: string | null) => {
    const key = keyOf(parent);
    setTree((current) => ({
      ...current,
      branches: {
        ...current.branches,
        [key]: { ...(current.branches[key] ?? empty), status: "error" },
      },
    }));
  }, []);

  const fetchBranch = useCallback(
    (
      parent: string | null,
      options: { cursor?: string | null; restart?: boolean } = {},
    ) =>
      engagementApi
        .comments(postId, {
          cursor: options.cursor,
          limit: PAGE,
          parentId: parent ?? undefined,
        })
        .then((page) => applyPage(parent, page, options))
        .catch(() => applyFailure(parent)),
    [postId, applyPage, applyFailure],
  );

  const load = useCallback(
    (
      parent: string | null,
      options: { cursor?: string | null; restart?: boolean } = {},
    ) => {
      const key = keyOf(parent);
      setTree((current) => ({
        ...current,
        branches: {
          ...current.branches,
          [key]: { ...(current.branches[key] ?? empty), status: "loading" },
        },
      }));
      return fetchBranch(parent, options);
    },
    [fetchBranch],
  );

  // The first page loads without a synchronous state change; "idle" renders as loading.
  useEffect(() => {
    void fetchBranch(null);
  }, [fetchBranch]);

  const rootStatus = tree.branches[ROOT]?.status ?? "idle";

  /** Loads and expands every level between the roots and a deep-linked comment. */
  const reveal = useCallback(
    async (context: CommentContext) => {
      const { path, target } = context;
      const fetched: {
        parent: string | null;
        page: Awaited<ReturnType<typeof engagementApi.comments>>;
        partial: boolean;
      }[] = [];
      for (let index = 0; index < path.length; index++) {
        const parent = index === 0 ? null : path[index - 1].id;
        const loaded = treeRef.current.branches[keyOf(parent)];
        if (loaded?.ids.includes(path[index].id)) continue;
        const cursor = path[index].siblingsCursor;
        const page = await engagementApi.comments(postId, {
          cursor,
          limit: PAGE,
          parentId: parent ?? undefined,
        });
        fetched.push({ parent, page, partial: cursor !== null });
      }
      setTree((current) => {
        let items = withItems(current, [target]);
        const branches = { ...current.branches };
        for (const { parent, page, partial } of fetched) {
          items = {
            ...items,
            ...Object.fromEntries(page.items.map((i) => [i.id, i])),
          };
          const key = keyOf(parent);
          const previous = branches[key];
          branches[key] = partial
            ? {
                ids: order(
                  items,
                  page.items.map((i) => i.id),
                ),
                cursor: page.nextCursor,
                status: "ready",
                partial: true,
                more: page.nextCursor !== null,
              }
            : {
                ids: order(items, [
                  ...(previous?.ids ?? []),
                  ...page.items.map((i) => i.id),
                ]),
                cursor: page.nextCursor,
                status: "ready",
                partial: previous?.partial ?? false,
                more: page.nextCursor !== null,
                fresh: previous?.fresh,
              };
        }
        const expanded = { ...current.expanded };
        for (const node of path.slice(0, -1)) expanded[node.id] = true;
        return { items, branches, expanded };
      });
    },
    [postId],
  );

  const deepLink = useCommentDeepLink({
    postId,
    enabled: rootStatus === "ready",
    reveal,
  });

  useEffect(() => {
    if (deepLink.status !== "done" || !deepLink.targetId) return;
    const id = deepLink.targetId;
    document.getElementById(`comment-${id}`)?.scrollIntoView({
      block: "center",
      behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
    const start = setTimeout(() => setArrivedId(id), 0);
    const end = setTimeout(() => setArrivedId(null), ARRIVAL_MS);
    return () => {
      clearTimeout(start);
      clearTimeout(end);
    };
  }, [deepLink.status, deepLink.targetId]);

  function toggleReplies(id: string) {
    const current = treeRef.current;
    if (current.expanded[id]) {
      const hidden = new Set([id, ...descendantsOf(current, id)]);
      setTree((state) => ({
        ...state,
        expanded: Object.fromEntries(
          Object.entries(state.expanded).filter(([key]) => !hidden.has(key)),
        ),
      }));
      return;
    }
    setTree((state) => ({
      ...state,
      expanded: { ...state.expanded, [id]: true },
    }));
    const branch = current.branches[id];
    if (!branch || branch.status === "idle" || branch.status === "error") {
      void load(id);
    }
  }

  function posted(comment: CommentItem) {
    const key = keyOf(comment.parentId);
    setTree((current) => {
      const items = withItems(current, [comment]);
      if (comment.parentId && items[comment.parentId]) {
        const parent = items[comment.parentId];
        items[parent.id] = { ...parent, replyCount: parent.replyCount + 1 };
      }
      const branch = current.branches[key] ?? { ...empty, status: "ready" };
      return {
        items,
        branches: {
          ...current.branches,
          [key]: {
            ...branch,
            ids: order(items, [...branch.ids, comment.id]),
            // A new top-level comment goes first; replies stay in thread order.
            fresh: comment.parentId
              ? branch.fresh
              : [comment.id, ...(branch.fresh ?? [])],
          },
        },
        expanded: comment.parentId
          ? { ...current.expanded, [comment.parentId]: true }
          : current.expanded,
      };
    });
    adjust(1);
    setReplying(null);
  }

  async function remove(id: string) {
    setConfirming(null);
    setReplying((current) => (current === id ? null : current));
    try {
      const removed = await engagementApi.deleteComment(postId, id);
      setTree((current) => ({
        ...current,
        items: { ...current.items, [id]: removed },
      }));
      adjust(-1);
    } catch {
      toast.error("We couldn't delete that comment. Try again.");
    }
  }

  function handleLiked(id: string, liked: boolean, likeCount: number) {
    setTree((current) => {
      const existing = current.items[id];
      if (!existing) return current;
      return {
        ...current,
        items: {
          ...current.items,
          [id]: {
            ...existing,
            likeCount,
            viewer: {
              ...existing.viewer,
              liked,
              isOwner: existing.viewer?.isOwner ?? false,
            },
          },
        },
      };
    });
  }

  function renderBranch(parent: string | null, depth = 0) {
    const branch = tree.branches[keyOf(parent)];
    if (!branch) return null;
    const fresh = (branch.fresh ?? []).filter((id) => branch.ids.includes(id));
    const ids = [...fresh, ...branch.ids.filter((id) => !fresh.includes(id))];
    const target = parent ? tree.items[parent] : undefined;
    const replyingTo =
      depth >= FLAT_DEPTH && target
        ? target.removed
          ? "a deleted comment"
          : target.author.displayName
        : undefined;
    return (
      <>
        {branch.partial && (
          <button
            type="button"
            className={styles.more}
            onClick={() => void load(parent, { restart: true })}
          >
            Show earlier {parent ? "replies" : "comments"}
          </button>
        )}
        {ids.map((id) => {
          const comment = tree.items[id];
          return (
            <CommentNode
              key={id}
              postId={postId}
              comment={comment}
              depth={depth}
              replyingTo={replyingTo}
              expanded={!!tree.expanded[id]}
              repliesStatus={tree.branches[id]?.status ?? "idle"}
              replying={replying === id}
              confirmingDelete={confirming === id}
              arrived={arrivedId === id}
              onToggleReplies={() => toggleReplies(id)}
              onReply={() => setReplying(id)}
              onCancelReply={() => setReplying(null)}
              onReplyPosted={posted}
              onAskDelete={() => setConfirming(id)}
              onCancelDelete={() => setConfirming(null)}
              onConfirmDelete={() => void remove(id)}
              onLiked={handleLiked}
            >
              {renderBranch(id, depth + 1)}
            </CommentNode>
          );
        })}
        {branch.more && (
          <button
            type="button"
            className={styles.more}
            disabled={branch.status === "loading"}
            onClick={() => void load(parent, { cursor: branch.cursor })}
          >
            {parent ? "Load more replies" : "Load more comments"}
          </button>
        )}
      </>
    );
  }

  const roots = tree.branches[ROOT];
  return (
    <section
      className={styles.section}
      aria-labelledby="comments-heading"
      id="comments"
    >
      <h2 id="comments-heading" className={styles.heading}>
        {count === null ? "Comments" : `Comments (${count})`}
      </h2>
      <CommentComposer postId={postId} onPosted={posted} />
      {deepLink.status === "missing" && (
        <p className={styles.notice} role="status">
          This comment is no longer available.
        </p>
      )}
      <div className={styles.list}>
        {roots?.status === "error" && (
          <div role="alert" className={styles.error}>
            We couldn&apos;t load comments.{" "}
            <button
              type="button"
              className={styles.more}
              onClick={() => void load(null)}
            >
              Try again
            </button>
          </div>
        )}
        {roots?.status === "ready" && roots.ids.length === 0 && (
          <p className={styles.status}>
            No comments yet. Be the first to share a thought.
          </p>
        )}
        {renderBranch(null)}
        {(roots?.status ?? "loading") === "loading" &&
          roots?.ids.length === 0 && (
            <p className={styles.status} role="status">
              Loading comments…
            </p>
          )}
      </div>
    </section>
  );
}
