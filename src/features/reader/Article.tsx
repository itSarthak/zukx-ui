import Image from "next/image";
import { ReaderBody } from "@/shared/reader/ReaderBody";
import { ArticleEngagement } from "@/features/engagement/components/ArticleEngagement";
import { ReadTracker } from "@/features/readership/ReadTracker";
import { viewsLabel } from "@/features/readership/format";
import { ArticleOutline } from "./ArticleOutline";
import { extractOutlineHeadings } from "./reader-outline";
import { TagLinks } from "./AuthorWall";
import { ReaderShell } from "./ReaderShell";
import { ShareArticle } from "./ShareArticle";
import { PublishedDate } from "./WallPostList";
import { articlePath, imagePath, wallPath } from "./reader-links";
import { resolveAppOrigin } from "./social-metadata";
import type { PublicArticle } from "./reader-types";
import styles from "./reader.module.css";

export function Article({
  article,
  owner = false,
}: {
  article: PublicArticle;
  owner?: boolean;
}) {
  const {
    handle,
    authorName,
    blocks,
    title,
    description,
    tags,
    coverAssetId,
    firstPublishedAt,
    wide,
    readerThemeCode,
  } = article;
  const subtitle = blocks.find((block) => block.type === "subtitle");
  const body = blocks.filter((block) => block !== subtitle);
  const headings = extractOutlineHeadings(body);
  const origin = resolveAppOrigin(article.canonicalUrl);
  const canonical =
    article.canonicalUrl ||
    new URL(articlePath(handle, article.slug), origin).toString();
  const coverUrl = coverAssetId
    ? new URL(imagePath(coverAssetId, owner), origin).toString()
    : undefined;
  const jsonLd = !owner
    ? {
        "@context": "https://schema.org",
        "@type": "BlogPosting",
        headline: title || "Untitled post",
        description:
          subtitle?.text ||
          description ||
          `Read "${title || "Untitled post"}" by ${authorName} on ZUKX.`,
        datePublished: firstPublishedAt || undefined,
        author: {
          "@type": "Person",
          name: authorName,
          url: new URL(wallPath(handle), origin).toString(),
        },
        publisher: {
          "@type": "Organization",
          name: "ZUKX",
          url: "https://zukx.blog",
        },
        mainEntityOfPage: canonical,
        ...(coverUrl ? { image: coverUrl } : {}),
      }
    : null;

  return (
    <ReaderShell
      handle={handle}
      name={authorName}
      palette={["green", "mono", "blue"][readerThemeCode - 1] ?? "mono"}
    >
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
          }}
        />
      )}
      <article className={styles.publication} data-wide={wide || undefined}>
        <header className={styles.publicationHeader}>
          <a href={wallPath(handle)} className={styles.readerReturn}>
            ← All articles
          </a>
          <h1>{title || "Untitled post"}</h1>
          {(subtitle?.text || description) && (
            <p className={styles.publicationDeck}>
              {subtitle?.text || description}
            </p>
          )}
          <div className={styles.publicationMeta}>
            <a href={wallPath(handle)}>{authorName}</a>
            <span aria-hidden="true">·</span>
            <PublishedDate value={firstPublishedAt} />
            {tags[0] && (
              <>
                <span aria-hidden="true">·</span>
                <span>{tags[0].label}</span>
              </>
            )}
            {!owner && (article.uniqueViews ?? 0) > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>{viewsLabel(article.uniqueViews ?? 0)}</span>
              </>
            )}
          </div>
        </header>
        {coverAssetId && (
          <Image
            unoptimized
            className={styles.publicationCover}
            src={imagePath(coverAssetId, owner)}
            width={900}
            height={540}
            alt={title || "Article cover image"}
          />
        )}
        <ArticleOutline headings={headings} floating />
        <div className={styles.publicationBody} data-read-target="">
          <ReaderBody blocks={body} owner={owner} />
        </div>
        <TagLinks handle={handle} tags={tags} />
        <ShareArticle path={articlePath(handle, article.slug)} />
        {!owner && article.postId && (
          <>
            <ReadTracker
              postId={article.postId}
              thresholdSeconds={article.readThresholdSeconds ?? 10}
            />
            <ArticleEngagement postId={article.postId} />
          </>
        )}
      </article>
    </ReaderShell>
  );
}
