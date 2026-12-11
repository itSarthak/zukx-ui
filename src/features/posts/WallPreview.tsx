"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Spinner } from "@/shared/ui/loading/LoadingPrimitives";
import { fetchWithRetryToast } from "@/shared/ui/loading/retry-action";
import { WallSkeleton } from "@/shared/ui/loading/PageSkeletons";
import { PublicationModal } from "@/features/publishing/PublicationModal";
import { excerpt } from "@/features/reader/excerpt";
import { imagePath } from "@/features/reader/reader-links";
import { PublishedDate } from "@/features/reader/WallPostList";
import type { Card, Wall } from "@/features/reader/reader-types";
import readerStyles from "@/features/reader/reader.module.css";
import styles from "./posts.module.css";

function hasValidDate(value: string | null | undefined): value is string {
  return Boolean(value && !Number.isNaN(Date.parse(value)));
}

function previewHref(post: Card) {
  return post.ownerPostId
    ? "/posts/" + post.ownerPostId + "?preview=live"
    : null;
}

function PreviewFeatureCard({ post }: { post: Card }) {
  const href = previewHref(post);
  const showDate = hasValidDate(post.firstPublishedAt);
  const content = (
    <>
      {post.coverAssetId && (
        <Image
          unoptimized
          className={readerStyles.featurePhoto}
          src={imagePath(post.coverAssetId, true)}
          alt=""
          width={900}
          height={500}
        />
      )}
      <div className={readerStyles.featureCopy}>
        {(showDate || post.firstTag) && (
          <div className={readerStyles.publicationMeta}>
            {showDate && <PublishedDate value={post.firstPublishedAt} />}
            {post.firstTag && (
              <>
                {showDate && <span aria-hidden="true">·</span>}
                <span>{post.firstTag}</span>
              </>
            )}
          </div>
        )}
        <h3>{post.title}</h3>
        {post.description && (
          <p className={readerStyles.clamp}>{excerpt(post.description)}</p>
        )}
      </div>
    </>
  );

  return (
    <article
      className={readerStyles.featuredCard}
      data-position={post.position ?? undefined}
    >
      {href ? (
        <a href={href} className={readerStyles.featuredLink}>
          {content}
        </a>
      ) : (
        <div className={readerStyles.featuredLink}>{content}</div>
      )}
    </article>
  );
}

export function WallPreviewBody() {
  const [wall, setWall] = useState<Wall | null>(null);
  const [error, setError] = useState(false);
  const [cursor, setCursor] = useState("");
  const [loadingMore, setLoadingMore] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const query = cursor ? "?" + new URLSearchParams({ cursor }) : "";
    fetchWithRetryToast("/api/me/wall-preview" + query, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("Unable to load preview");
        const next: Wall = await response.json();
        if (!controller.signal.aborted) {
          setWall(next);
          setLoadingMore(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setError(true);
          setLoadingMore(false);
        }
      });
    return () => controller.abort();
  }, [cursor]);

  return (
    <article className={styles.wallBody}>
      {error ? (
        <p role="alert" className={styles.wallMutedText}>
          The wall preview couldn’t be loaded. Try again.
        </p>
      ) : wall ? (
        <>
          <section className={readerStyles.profileHeader}>
            <div className={readerStyles.wallBanner}>
              {wall.profile.wallCoverAssetId && (
                <Image
                  unoptimized
                  className={readerStyles.wallCover}
                  src={imagePath(wall.profile.wallCoverAssetId, true)}
                  alt=""
                  width={1060}
                  height={360}
                />
              )}
            </div>
            <div className={readerStyles.authorMasthead}>
              <div className={readerStyles.authorAvatar} aria-hidden="true">
                {wall.profile.profileImageAssetId ? (
                  <Image
                    unoptimized
                    src={imagePath(wall.profile.profileImageAssetId, true)}
                    alt=""
                    width={108}
                    height={108}
                  />
                ) : (
                  wall.profile.name
                    .split(/\s+/)
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((part) => [...part][0])
                    .join("")
                    .toUpperCase()
                )}
              </div>
              <div className={readerStyles.authorMeta}>
                <h1>{wall.profile.name}</h1>
                <div className={readerStyles.authorByline}>
                  <span>@{wall.profile.handle}</span>
                  {typeof wall.total === "number" && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className={readerStyles.wallCount}>
                        {wall.total} {wall.total === 1 ? "article" : "articles"}
                      </span>
                    </>
                  )}
                </div>
                {wall.profile.bio && <p>{wall.profile.bio}</p>}
              </div>
            </div>
          </section>

          {wall.featured.length > 0 && (
            <section className={readerStyles.featureSection}>
              <h2 className={readerStyles.sectionTitle}>Featured</h2>
              <div className={readerStyles.featureGrid}>
                {wall.featured.map((post) => (
                  <PreviewFeatureCard key={post.slug} post={post} />
                ))}
              </div>
            </section>
          )}

          <section className={readerStyles.archiveSection}>
            <div className={readerStyles.archiveHeader}>
              <h2 className={readerStyles.sectionTitle}>All articles</h2>
              {Array.isArray(wall.tags) && wall.tags.length > 0 && (
                <div className={readerStyles.publicTags} aria-label="Tags">
                  {wall.tags.map((tag) => (
                    <span key={tag.slug} className={readerStyles.tagLink}>
                      {tag.label}
                    </span>
                  ))}
                </div>
              )}
            </div>
            {wall.posts.length ? (
              <ul className={readerStyles.publicPosts}>
                {wall.posts.map((post) => {
                  const href = previewHref(post);
                  return (
                    <li className={readerStyles.publicPostRow} key={post.slug}>
                      <div>
                        <div className={readerStyles.titleExcerpt}>
                          {href ? (
                            <a
                              href={href}
                              className={readerStyles.archiveTitle}
                            >
                              {post.title}
                            </a>
                          ) : (
                            <span className={readerStyles.archiveTitle}>
                              {post.title}
                            </span>
                          )}
                        </div>
                        {post.description && (
                          <p className={readerStyles.clamp}>
                            {excerpt(post.description)}
                          </p>
                        )}
                      </div>
                      {hasValidDate(post.firstPublishedAt) && (
                        <PublishedDate value={post.firstPublishedAt} />
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className={styles.wallMutedText}>No published posts yet.</p>
            )}
            {wall.cursor && (
              <button
                type="button"
                className={styles.wallMoreButton}
                disabled={loadingMore}
                aria-busy={loadingMore || undefined}
                onClick={() => {
                  setLoadingMore(true);
                  setCursor(wall.cursor ?? "");
                }}
              >
                {loadingMore ? (
                  <>
                    <Spinner size={13} /> Loading…
                  </>
                ) : (
                  "More articles"
                )}
              </button>
            )}
          </section>
        </>
      ) : (
        <WallSkeleton compact />
      )}
    </article>
  );
}

export function WallPreview({
  theme,
  onClose,
}: {
  theme: string;
  onClose: () => void;
}) {
  return (
    <PublicationModal
      title="Wall preview"
      className={styles.wallPreview}
      theme={theme}
      palette="mono"
      onClose={onClose}
    >
      <WallPreviewBody />
    </PublicationModal>
  );
}
