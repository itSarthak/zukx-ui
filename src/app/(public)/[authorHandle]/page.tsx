import { notFound } from "next/navigation";
import { cache } from "react";
import { AuthorWall } from "@/features/reader/AuthorWall";
import { ReaderMessage, noticeTitle } from "@/features/reader/ReaderMessage";
import { decodeHandleParam, readWall } from "@/features/reader/reader-api";
import { buildWallMetadata } from "@/features/reader/social-metadata";

export const dynamic = "force-dynamic";
const load = cache(readWall);

type Props = {
  params: Promise<{ authorHandle: string }>;
  searchParams: Promise<{
    tag?: string | string[];
    cursor?: string | string[];
  }>;
};

async function data({ params, searchParams }: Props) {
  const [{ authorHandle }, query] = await Promise.all([params, searchParams]);
  const tag = typeof query.tag === "string" ? query.tag : undefined;
  const cursor = typeof query.cursor === "string" ? query.cursor : undefined;
  return {
    wall: await load(decodeHandleParam(authorHandle), tag, cursor),
    tag,
    cursor,
  };
}

export async function generateMetadata(props: Props) {
  const { wall, tag, cursor } = await data(props);
  if (wall.state !== "public")
    return {
      title: noticeTitle(wall),
      robots: { index: false, follow: false },
    };
  return buildWallMetadata(wall, tag, cursor);
}

export default async function WallPage(props: Props) {
  const { wall, tag } = await data(props);
  if (wall.state === "missing") notFound();
  if (wall.state !== "public") return <ReaderMessage notice={wall} />;
  return <AuthorWall wall={wall} activeTag={tag} />;
}
