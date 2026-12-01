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

export function decodeHandleParam(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export async function readWall(handle: string, tag?: string, cursor?: string) {
  const normalized = decodeHandleParam(handle);
  if (!handlePattern.test(normalized)) return missing;
  const query = new URLSearchParams();
  if (tag) query.set("tag", tag);
  if (cursor) query.set("cursor", cursor);
  return read<Wall>(authorEndpoint(normalized) + "?" + query);
}

export async function readArticle(handle: string, slug: string) {
  const normalized = decodeHandleParam(handle);
  if (
    !handlePattern.test(normalized) ||
    !slugPattern.test(slug) ||
    slug.length > 120
  )
    return missing;
  return read<PublicArticle>(authorEndpoint(normalized) + "/posts/" + slug);
}
