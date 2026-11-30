import { quarkusFetch } from "@/shared/server/quarkus";
import type { PublicArticle, ReaderNotice, Wall } from "./reader-types";

const handlePattern = /^@[a-z][a-z0-9-]{2,29}$/;
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const missing = { state: "missing" } as const;

function authorEndpoint(handle: string) {
  return "/api/v1/reader/authors/" + handle.slice(1);
}

async function read<T>(path: string): Promise<T | ReaderNotice> {
  const response = await quarkusFetch(path);
  if (response.status === 404) return missing;
  if (response.status === 422) return missing;
  if (!response.ok) throw new Error("The reader could not be loaded.");
  return response.json();
}

export async function readWall(handle: string, tag?: string, cursor?: string) {
  if (!handlePattern.test(handle)) return missing;
  const query = new URLSearchParams();
  if (tag) query.set("tag", tag);
  if (cursor) query.set("cursor", cursor);
  return read<Wall>(authorEndpoint(handle) + "?" + query);
}

export async function readArticle(handle: string, slug: string) {
  if (
    !handlePattern.test(handle) ||
    !slugPattern.test(slug) ||
    slug.length > 120
  )
    return missing;
  return read<PublicArticle>(authorEndpoint(handle) + "/posts/" + slug);
}
