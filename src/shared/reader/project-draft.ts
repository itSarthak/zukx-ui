import { authorOnly } from "@/features/canvas/blocks/block-registry";
import type { Draft } from "@/features/canvas/canvas-store";

export function projectDraft(draft: Draft) {
  return {
    title: draft.title.trim(),
    description: draft.description?.trim() ?? "",
    blocks: draft.blocks.filter((block) => {
      if (authorOnly(block)) return false;
      switch (block.type) {
        case "image":
          return Boolean(block.assetId);
        case "url-embed":
          return Boolean(block.url?.trim());
        case "html-embed":
          return Boolean(block.html?.trim());
        case "divider":
        case "table":
          return true;
        default:
          return Boolean(block.text?.trim());
      }
    }),
    coverAssetId: draft.thumbnailAssetId ?? null,
    canonicalUrlOverride: draft.canonicalUrlOverride ?? null,
    readerThemeCode: draft.readerThemeCode ?? 2,
    wide: draft.wide ?? false,
    contentFormatVersion: draft.contentFormatVersion,
    tagLabels: draft.tagLabels ?? [],
  };
}

export type ReaderDocument = ReturnType<typeof projectDraft>;

function serialize(value: unknown) {
  return JSON.stringify(value, (_key, part) =>
    part && typeof part === "object" && !Array.isArray(part)
      ? Object.fromEntries(
          Object.keys(part)
            .sort()
            .map((name) => [name, part[name]]),
        )
      : part,
  );
}

export function readerHasChanges(draft: Draft, live: ReaderDocument) {
  return serialize(projectDraft(draft)) !== serialize(live);
}
