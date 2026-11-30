"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { PublicationModal } from "@/features/publishing/PublicationModal";
import { imagePath, wallPath } from "@/features/reader/reader-links";
import type { Wall } from "@/features/reader/reader-types";
import styles from "./posts.module.css";

export function WallPreview({
  theme,
  onClose,
}: {
  theme: string;
  onClose: () => void;
}) {
  const [wall, setWall] = useState<Wall | null>(null);
  const [error, setError] = useState(false);
  const [cursor, setCursor] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const query = cursor ? "?" + new URLSearchParams({ cursor }) : "";
    fetch("/api/me/wall-preview" + query, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("Unable to load preview");
        const next: Wall = await response.json();
        if (!controller.signal.aborted) setWall(next);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [cursor]);

  return (
    <PublicationModal
      title="Wall preview"
      className={styles.wallPreview}
      theme={theme}
      palette="mono"
      onClose={onClose}
    >
      <article className={styles.wallBody}>
        {error ? (
          <p role="alert">The wall preview couldn’t be loaded. Try again.</p>
        ) : wall ? (
          <>
            {wall.profile.wallCoverAssetId && (
              <Image
                unoptimized
                className={styles.wallCover}
                src={imagePath(wall.profile.wallCoverAssetId, true)}
                alt=""
                width={680}
                height={240}
              />
            )}
            <div className={styles.wallIdentity}>
              {wall.profile.profileImageAssetId && (
                <Image
                  unoptimized
                  src={imagePath(wall.profile.profileImageAssetId, true)}
                  alt=""
                  width={56}
                  height={56}
                />
              )}
              <div>
                <h1>{wall.profile.name}</h1>
                <span>{wallPath(wall.profile.handle)}</span>
              </div>
            </div>
            {wall.profile.bio && <p>{wall.profile.bio}</p>}
            {wall.featured.length > 0 && (
              <section>
                <h2>Featured</h2>
                <ul>
                  {wall.featured.map((post) => (
                    <PreviewLink key={post.slug} post={post} />
                  ))}
                </ul>
              </section>
            )}
            {wall.posts.length ? (
              <ul>
                {wall.posts.map((post) => (
                  <PreviewLink key={post.slug} post={post} />
                ))}
              </ul>
            ) : (
              <p>No published posts yet.</p>
            )}
            {wall.cursor && (
              <button
                type="button"
                onClick={() => setCursor(wall.cursor ?? "")}
              >
                More articles
              </button>
            )}
          </>
        ) : (
          <p role="status">Loading wall…</p>
        )}
      </article>
    </PublicationModal>
  );
}

function PreviewLink({ post }: { post: Wall["posts"][number] }) {
  return (
    <li>
      {post.ownerPostId ? (
        <a href={"/posts/" + post.ownerPostId + "?preview=live"}>
          {post.title}
        </a>
      ) : (
        post.title
      )}
    </li>
  );
}
