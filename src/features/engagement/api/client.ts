/** Typed browser client for the same-origin engagement BFF routes. */

export type AvatarTone = 0 | 1 | 2 | 3 | 4 | 5;

export type Viewer = { displayName: string; avatarTone: AvatarTone };

export type Engagement = {
  likeCount: number;
  commentCount: number;
  viewer: { liked: boolean; bookmarked: boolean; isAuthor: boolean } | null;
};

export type Liker = {
  displayName: string;
  avatarTone: AvatarTone;
  avatarAssetId?: string;
  /** Present instead of an asset id when there is no public picture; see default-avatars.ts. */
  avatarSeed?: number;
  likedAt: string;
};

export type LikerPage = {
  items: Liker[];
  nextCursor: string | null;
  total: number;
};

export type CommentAuthor = {
  displayName: string;
  avatarTone: AvatarTone;
  isArticleAuthor: boolean;
  /** Profile image, present only when the account has a publicly viewable one. */
  avatarAssetId?: string;
  /** Present instead when there is none (private account, or no picture set). */
  avatarSeed?: number;
};

export type CommentItem = {
  id: string;
  parentId: string | null;
  createdAt: string;
  author: CommentAuthor;
  body?: string;
  removed: boolean;
  likeCount?: number;
  replyCount: number;
  viewer: { liked: boolean; isOwner: boolean } | null;
};

export type CommentPage = { items: CommentItem[]; nextCursor: string | null };

export type CommentContext = {
  path: { id: string; siblingsCursor: string | null }[];
  target: CommentItem;
};

export type BookmarkItem =
  | {
      postId: string;
      available: true;
      title: string;
      authorName: string;
      url: string;
      summary: string;
      savedAt: string;
    }
  | { postId: string; available: false; savedAt: string };

export type BookmarkFilter = "all" | "available" | "unavailable";

export type BookmarkPage = {
  items: BookmarkItem[];
  nextCursor: string | null;
  counts?: { all: number; available: number; unavailable: number };
};

export type NotificationItem =
  | {
      id: string;
      kind: "post_comment" | "comment_reply" | "post_like" | "comment_like";
      actor: {
        displayName: string;
        avatarTone: AvatarTone;
        avatarAssetId?: string;
        avatarSeed?: number;
      };
      postTitle: string;
      /** The comment or reply text; absent when someone liked the article itself. */
      excerpt?: string;
      createdAt: string;
      read: boolean;
      available: true;
    }
  | { id: string; createdAt: string; read: boolean; available: false };

export type NotificationPage = {
  items: NotificationItem[];
  nextCursor: string | null;
  counts: { unread: number; all: number };
  markAllThrough: string;
};

export type RealtimeToken = { token: string; expiresAt: string; topic: string };

export class EngagementApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly retryAfter: number | null,
  ) {
    super(code);
  }
}

async function call<T>(
  method: "GET" | "POST" | "PUT" | "DELETE",
  path: string,
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch(path, {
    method,
    cache: "no-store",
    credentials: "same-origin",
    signal,
    ...(body === undefined
      ? {}
      : {
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        }),
  });
  if (!response.ok) {
    const detail = (await response.json().catch(() => ({}))) as {
      code?: string;
    };
    const retry = Number(response.headers.get("retry-after"));
    throw new EngagementApiError(
      response.status,
      detail.code ?? "INTERNAL_ERROR",
      Number.isFinite(retry) && retry > 0 ? retry : null,
    );
  }
  return (await response.json()) as T;
}

function query(values: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  return search.size ? "?" + search : "";
}

const post = (postId: string) => "/api/posts/" + postId;

export const engagementApi = {
  viewer: (signal?: AbortSignal) =>
    call<{ viewer: Viewer | null }>(
      "GET",
      "/api/auth/viewer",
      undefined,
      signal,
    ),

  engagement: (postId: string, signal?: AbortSignal) =>
    call<Engagement>("GET", post(postId) + "/engagement", undefined, signal),
  like: (postId: string) =>
    call<{ liked: boolean; likeCount: number }>("PUT", post(postId) + "/like"),
  unlike: (postId: string) =>
    call<{ liked: boolean; likeCount: number }>(
      "DELETE",
      post(postId) + "/like",
    ),

  /** Who liked the article; only its author is allowed to ask. */
  likers: (
    postId: string,
    options: { cursor?: string | null } = {},
    signal?: AbortSignal,
  ) =>
    call<LikerPage>(
      "GET",
      post(postId) + "/likes" + query({ cursor: options.cursor ?? undefined }),
      undefined,
      signal,
    ),

  comments: (
    postId: string,
    options: { cursor?: string | null; limit?: number; parentId?: string } = {},
    signal?: AbortSignal,
  ) =>
    call<CommentPage>(
      "GET",
      post(postId) +
        "/comments" +
        query({
          cursor: options.cursor ?? undefined,
          limit: options.limit,
          parentId: options.parentId,
        }),
      undefined,
      signal,
    ),
  createComment: (
    postId: string,
    input: { id: string; parentId?: string; body: string },
  ) => call<CommentItem>("POST", post(postId) + "/comments", input),
  deleteComment: (postId: string, id: string) =>
    call<CommentItem>("DELETE", post(postId) + "/comments/" + id),
  commentContext: (postId: string, id: string, signal?: AbortSignal) =>
    call<CommentContext>(
      "GET",
      post(postId) + "/comments/" + id + "/context",
      undefined,
      signal,
    ),
  likeComment: (postId: string, id: string) =>
    call<{ liked: boolean; likeCount: number }>(
      "PUT",
      post(postId) + "/comments/" + id + "/like",
    ),
  unlikeComment: (postId: string, id: string) =>
    call<{ liked: boolean; likeCount: number }>(
      "DELETE",
      post(postId) + "/comments/" + id + "/like",
    ),

  bookmarks: (
    options: { cursor?: string | null; filter?: BookmarkFilter } = {},
    signal?: AbortSignal,
  ) =>
    call<BookmarkPage>(
      "GET",
      "/api/me/bookmarks" +
        query({ cursor: options.cursor ?? undefined, filter: options.filter }),
      undefined,
      signal,
    ),
  bookmark: (postId: string) =>
    call<{ bookmarked: boolean }>("PUT", "/api/me/bookmarks/" + postId),
  unbookmark: (postId: string) =>
    call<{ bookmarked: boolean }>("DELETE", "/api/me/bookmarks/" + postId),

  unreadCount: (signal?: AbortSignal) =>
    call<{ unread: number }>(
      "GET",
      "/api/me/notifications/unread-count",
      undefined,
      signal,
    ),
  notifications: (
    options: { cursor?: string | null; unread?: boolean } = {},
    signal?: AbortSignal,
  ) =>
    call<NotificationPage>(
      "GET",
      "/api/me/notifications" +
        query({
          cursor: options.cursor ?? undefined,
          unread: options.unread ? "true" : undefined,
        }),
      undefined,
      signal,
    ),
  markRead: (id: string) =>
    call<{ read: boolean; targetUrl: string | null }>(
      "PUT",
      "/api/me/notifications/" + id + "/read",
    ),
  markAllRead: (through: string) =>
    call<{ marked: number; unread: number }>(
      "POST",
      "/api/me/notifications/read-all",
      { through },
    ),
  realtimeToken: () =>
    call<RealtimeToken>("POST", "/api/me/notifications/realtime-token"),
};
