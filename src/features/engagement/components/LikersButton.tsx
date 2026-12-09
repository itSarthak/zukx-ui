"use client";

import styles from "./BurstHeartLike.module.css";

/**
 * The heart an author sees on their own article. They cannot like it, so it opens the list of
 * people who did. It looks like the reader's heart and is filled once anyone has liked.
 */
export function LikersButton({
  count,
  onOpen,
}: {
  count: number;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      className={styles.control}
      data-filled={count > 0 || undefined}
      title="See who liked this article"
      aria-haspopup="dialog"
      aria-label={`See who liked this article, ${count} ${count === 1 ? "like" : "likes"}`}
      onClick={onOpen}
    >
      <span className={styles.iconWrap} aria-hidden="true">
        <svg className={styles.heart} viewBox="0 0 24 24">
          <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
        </svg>
      </span>
      <span className={styles.count}>{count}</span>
    </button>
  );
}
