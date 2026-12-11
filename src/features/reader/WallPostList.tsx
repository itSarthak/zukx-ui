import { excerpt } from "./excerpt";
import { articlePath } from "./reader-links";
import type { Card } from "./reader-types";
import styles from "./reader.module.css";

const date = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeZone: "UTC",
});

export function PublishedDate({ value }: { value: string }) {
  return <time dateTime={value}>{date.format(new Date(value))}</time>;
}

export function WallPostList({
  handle,
  posts,
}: {
  handle: string;
  posts: Card[];
}) {
  if (!posts.length) return <p>No articles to show.</p>;
  return (
    <ul className={styles.publicPosts}>
      {posts.map((post) => (
        <li className={styles.publicPostRow} key={post.slug}>
          <div>
            <div className={styles.titleExcerpt}>
              <a
                href={articlePath(handle, post.slug)}
                className={styles.archiveTitle}
                aria-describedby={
                  post.summary ? "excerpt-" + post.slug : undefined
                }
              >
                {post.title}
              </a>
              {post.summary && (
                <span
                  className={styles.excerpt}
                  id={"excerpt-" + post.slug}
                  role="tooltip"
                >
                  {excerpt(post.summary)}
                </span>
              )}
            </div>
            <p className={styles.clamp}>{excerpt(post.description)}</p>
          </div>
          <PublishedDate value={post.firstPublishedAt} />
        </li>
      ))}
    </ul>
  );
}
