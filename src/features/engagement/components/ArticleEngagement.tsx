"use client";

import { CommentCountProvider } from "../state/comment-count";
import { CommentSection } from "./CommentSection";
import { EngagementBar } from "./EngagementBar";

/** Everything readers can do beneath an article: like, comment, and (later) save. */
export function ArticleEngagement({ postId }: { postId: string }) {
  return (
    <CommentCountProvider>
      <EngagementBar postId={postId} />
      <CommentSection postId={postId} />
    </CommentCountProvider>
  );
}
