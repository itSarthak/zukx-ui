import Image from "next/image";
import { ReaderBody } from "@/shared/reader/ReaderBody";
import { ArticleOutline } from "./ArticleOutline";
import { extractOutlineHeadings } from "./reader-outline";
import { TagLinks } from "./AuthorWall";
import { ReaderShell } from "./ReaderShell";
import { ShareArticle } from "./ShareArticle";
import { PublishedDate } from "./WallPostList";
import { articlePath, imagePath, wallPath } from "./reader-links";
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
  return (
    <ReaderShell
      handle={handle}
      name={authorName}
      palette={["green", "mono", "blue"][readerThemeCode - 1]}
    >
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
          </div>
        </header>
        {coverAssetId && (
          <Image
            unoptimized
            className={styles.publicationCover}
            src={imagePath(coverAssetId, owner)}
            width={900}
            height={540}
            alt=""
          />
        )}
        <ArticleOutline headings={headings} floating />
        <div className={styles.publicationBody}>
          <ReaderBody blocks={body} owner={owner} />
        </div>
        <TagLinks handle={handle} tags={tags} />
        <ShareArticle path={articlePath(handle, article.slug)} />
      </article>
    </ReaderShell>
  );
}
