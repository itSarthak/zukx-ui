import { cache } from "react";
import { AuthorWall } from "@/features/reader/AuthorWall";
import { ReaderMessage, noticeTitle } from "@/features/reader/ReaderMessage";
import { decodeHandleParam, readWall } from "@/features/reader/reader-api";
import { wallPath } from "@/features/reader/reader-links";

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
  };
}

export async function generateMetadata(props: Props) {
  const { wall, tag } = await data(props);
  if (wall.state !== "public")
    return {
      title: noticeTitle(wall),
      robots: { index: false, follow: false },
    };
  const origin = process.env.ZUKX_APP_ORIGIN ?? "http://localhost:3000";
  return {
    title: wall.profile.name + " · ZUKX",
    description: wall.profile.bio,
    alternates: {
      canonical: new URL(wallPath(wall.profile.handle, tag), origin),
    },
  };
}

export default async function WallPage(props: Props) {
  const { wall, tag } = await data(props);
  if (wall.state !== "public") return <ReaderMessage notice={wall} />;
  return <AuthorWall wall={wall} activeTag={tag} />;
}
