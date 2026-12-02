import { fetchWithRetryToast } from "@/shared/ui/loading/retry-action";
import type { ReaderDocument } from "@/shared/reader/project-draft";

type Snapshot = Omit<ReaderDocument, "tagLabels"> & {
  revision: number;
  slug: string;
  publicUrl: string | null;
  privateAccount: boolean;
  pendingReaderChanges: boolean;
  tags: { slug: string; label: string }[];
};

export type LivePublication = Snapshot & { document: ReaderDocument };

export async function suggestSlug(id: string, title: string) {
  const response = await fetchWithRetryToast(
    endpoint(id) + "?suggestFor=" + encodeURIComponent(title),
    { cache: "no-store" },
  );
  if (!response.ok)
    throw new Error("The suggested address could not be loaded.");
  return ((await response.json()) as { slug: string }).slug;
}

export function slugFromTitle(title: string) {
  return (
    title
      .normalize("NFKD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .slice(0, 100)
      .replace(/^-|-$/g, "") || "untitled-post"
  );
}

function endpoint(id: string) {
  return "/api/me/posts/" + encodeURIComponent(id) + "/publication";
}

export async function readPublication(id: string, signal?: AbortSignal) {
  const response = await fetchWithRetryToast(endpoint(id), {
    cache: "no-store",
    signal,
  });
  if (response.status === 404) return null;
  return snapshot(response);
}

export async function writePublication(
  id: string,
  revision: number,
  slug: string,
  move = false,
) {
  const path = move
    ? "/api/me/posts/" + encodeURIComponent(id) + "/slug"
    : endpoint(id);
  return snapshot(
    await fetchWithRetryToast(path, {
      method: move ? "PATCH" : "PUT",
      headers: {
        "Content-Type": "application/json",
        "If-Match": '"revision-' + revision + '"',
      },
      body: JSON.stringify({ slug }),
    }),
  );
}

async function snapshot(response: Response): Promise<LivePublication> {
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    const field = Object.values(error?.fieldErrors ?? {}).find(
      (value) => typeof value === "string",
    );
    throw new Error(
      typeof field === "string"
        ? field
        : response.status === 409
          ? "That address is already in use or this action is unavailable."
          : response.status === 412
            ? "A newer revision is available. Review it and try again."
            : "The publication could not be saved or loaded. Try again.",
    );
  }
  const live: Snapshot = await response.json();
  const {
    title,
    description,
    blocks,
    coverAssetId,
    canonicalUrlOverride,
    readerThemeCode,
    wide,
    contentFormatVersion,
    tags,
  } = live;
  return {
    ...live,
    document: {
      title,
      description,
      blocks,
      coverAssetId,
      canonicalUrlOverride,
      readerThemeCode,
      wide,
      contentFormatVersion,
      tagLabels: tags.map(({ label }) => label),
    },
  };
}
