import Image from "next/image";
import { ReaderShell } from "./ReaderShell";
import { PublishedDate, WallPostList } from "./WallPostList";
import { excerpt } from "./excerpt";
import { articlePath, imagePath, wallPath } from "./reader-links";
import { resolveAppOrigin } from "./social-metadata";
import type { Card, Tag, Wall } from "./reader-types";
import styles from "./reader.module.css";

export function TagLinks({
  handle,
  tags,
  active,
}: {
  handle: string;
  tags: Tag[];
  active?: string;
}) {
  return tags.length ? (
    <div className={styles.publicTags} aria-label="Tags">
      {active && (
        <a href={wallPath(handle)} className={styles.tagLink}>
          All tags
        </a>
      )}
      {tags.map((tag) => (
        <a
          key={tag.slug}
          className={styles.tagLink}
          href={wallPath(handle, tag.slug)}
          aria-current={active === tag.slug ? "page" : undefined}
        >
          {tag.label}
        </a>
      ))}
    </div>
  ) : null;
}

function Feature({
  post,
  handle,
  owner,
}: {
  post: Card;
  handle: string;
  owner: boolean;
}) {
  return (
    <article className={styles.featuredCard} data-position={post.position}>
      <a href={articlePath(handle, post.slug)} className={styles.featuredLink}>
        {post.coverAssetId && (
          <Image
            unoptimized
            className={styles.featurePhoto}
            src={imagePath(post.coverAssetId, owner)}
            alt=""
            width={900}
            height={500}
          />
        )}
        <div className={styles.featureCopy}>
          <div className={styles.publicationMeta}>
            <PublishedDate value={post.firstPublishedAt} />
            {post.firstTag && (
              <>
                <span aria-hidden="true">·</span>
                <span>{post.firstTag}</span>
              </>
            )}
          </div>
          <h3>{post.title}</h3>
          <p className={styles.clamp}>{excerpt(post.description)}</p>
        </div>
      </a>
    </article>
  );
}

export function AuthorWall({
  wall,
  activeTag,
  owner = false,
}: {
  wall: Wall;
  activeTag?: string;
  owner?: boolean;
}) {
  const { profile, total, featured, posts, tags, cursor } = wall;
  const origin = resolveAppOrigin();
  const wallUrl = new URL(wallPath(profile.handle), origin).toString();
  const profileImg = profile.profileImageAssetId
    ? new URL(imagePath(profile.profileImageAssetId, owner), origin).toString()
    : undefined;
  const jsonLd = !owner
    ? {
        "@context": "https://schema.org",
        "@type": "ProfilePage",
        mainEntity: {
          "@type": "Person",
          name: profile.name,
          alternateName: `@${profile.handle}`,
          url: wallUrl,
          ...(profile.bio ? { description: profile.bio } : {}),
          ...(profileImg ? { image: profileImg } : {}),
        },
      }
    : null;

  return (
    <ReaderShell handle={profile.handle} name={profile.name}>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
          }}
        />
      )}
      <div className={styles.publicShell}>
        <section className={styles.profileHeader}>
          <div className={styles.wallBanner}>
            {profile.wallCoverAssetId && (
              <Image
                unoptimized
                className={styles.wallCover}
                src={imagePath(profile.wallCoverAssetId, owner)}
                alt=""
                width={1060}
                height={360}
              />
            )}
          </div>
          <div className={styles.authorMasthead}>
            <div className={styles.authorAvatar} aria-hidden="true">
              {profile.profileImageAssetId ? (
                <Image
                  unoptimized
                  src={imagePath(profile.profileImageAssetId, owner)}
                  width={108}
                  height={108}
                  alt=""
                />
              ) : (
                profile.name
                  .split(/\s+/)
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((part) => [...part][0])
                  .join("")
                  .toUpperCase()
              )}
            </div>
            <div className={styles.authorMeta}>
              <h1>{profile.name}</h1>
              <div className={styles.authorByline}>
                <span>@{profile.handle}</span>
                <span aria-hidden="true">·</span>
                <span className={styles.wallCount}>
                  {total} {total === 1 ? "article" : "articles"}
                </span>
              </div>
              {profile.bio && <p>{profile.bio}</p>}
            </div>
          </div>
        </section>
        {featured.length > 0 && (
          <section className={styles.featureSection}>
            <h2 className={styles.sectionTitle}>Featured</h2>
            <div className={styles.featureGrid}>
              {featured.map((post) => (
                <Feature
                  key={post.slug}
                  post={post}
                  handle={profile.handle}
                  owner={owner}
                />
              ))}
            </div>
          </section>
        )}
        <section className={styles.archiveSection}>
          <div className={styles.archiveHeader}>
            <h2 className={styles.sectionTitle}>All articles</h2>
            <TagLinks handle={profile.handle} tags={tags} active={activeTag} />
          </div>
          <WallPostList handle={profile.handle} posts={posts} />
          {cursor && (
            <a
              className={styles.more}
              href={wallPath(profile.handle, activeTag, cursor)}
            >
              More articles
            </a>
          )}
        </section>
      </div>
    </ReaderShell>
  );
}
