import { notFound } from "next/navigation";
import { cache } from "react";
import { Article } from "@/features/reader/Article";
import { ReaderMessage, noticeTitle } from "@/features/reader/ReaderMessage";
import { decodeHandleParam, readArticle } from "@/features/reader/reader-api";
import { buildArticleMetadata } from "@/features/reader/social-metadata";

export const dynamic = "force-dynamic";
const load = cache(readArticle);

type Props = { params: Promise<{ authorHandle: string; blogSlug: string }> };

async function data({ params }: Props) {
  const { authorHandle, blogSlug } = await params;
  return load(decodeHandleParam(authorHandle), blogSlug);
}

export async function generateMetadata(props: Props) {
  const article = await data(props);
  if (article.state !== "public")
    return {
      title: noticeTitle(article),
      robots: { index: false, follow: false },
    };
  return buildArticleMetadata(article);
}

export default async function ArticlePage(props: Props) {
  const article = await data(props);
  if (article.state === "missing" || article.state === "moved") notFound();
  if (article.state !== "public") return <ReaderMessage notice={article} />;
  return <Article article={article} />;
}
