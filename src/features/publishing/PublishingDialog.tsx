"use client";

import { useState } from "react";
import type { Draft } from "@/features/canvas/canvas-store";
import { uploadImage } from "@/features/canvas/BlockEditor";
import { projectDraft } from "@/shared/reader/project-draft";
import { safeHttpUrl } from "@/shared/ui/SafeEmbed";
import { PublicationModal } from "./PublicationModal";
import { readerPalettes } from "./ReaderPreview";
import styles from "./publishing.module.css";

export type PublishingSettings = Pick<
  Draft,
  | "description"
  | "thumbnailAssetId"
  | "tagLabels"
  | "canonicalUrlOverride"
  | "readerThemeCode"
  | "wide"
> & { slug: string };

export function PublishingDialog({
  draft,
  suggestedSlug,
  theme,
  published = false,
  onPublish,
  onSave,
  onClose,
}: {
  draft: Draft;
  suggestedSlug: string;
  theme?: string;
  published?: boolean;
  onPublish: (settings: PublishingSettings) => Promise<void>;
  onSave?: (settings: PublishingSettings) => Promise<void>;
  onClose: () => void;
}) {
  const [slug, setSlug] = useState(suggestedSlug);
  const [description, setDescription] = useState(draft.description ?? "");
  const [thumbnailAssetId, setThumbnail] = useState(
    draft.thumbnailAssetId ?? null,
  );
  const [tags, setTags] = useState(draft.tagLabels?.join(", ") ?? "");
  const [canonical, setCanonical] = useState(draft.canonicalUrlOverride ?? "");
  const [readerThemeCode, setReaderTheme] = useState(
    draft.readerThemeCode ?? 1,
  );
  const [wide, setWide] = useState(draft.wide ?? false);
  const [confirmation, setConfirmation] = useState<PublishingSettings | null>(
    null,
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "The settings could not be saved.",
      );
    } finally {
      setBusy(false);
    }
  }

  function settings() {
    const unique = new Map<string, string>();
    for (const entry of tags.split(",")) {
      const label = entry.normalize("NFC").trim().replace(/\s+/g, " ");
      if (label && !unique.has(label.toLowerCase()))
        unique.set(label.toLowerCase(), label);
    }
    const tagLabels = [...unique.values()];
    if (tagLabels.length > 5) throw new Error("Use up to five tags.");
    if (tagLabels.some((tag) => tag.length > 80))
      throw new Error("Keep each tag under 81 characters.");
    const address = canonical.trim();
    const canonicalUrlOverride = address ? safeHttpUrl(address) : null;
    if (
      address &&
      (!address.startsWith("https://") ||
        !canonicalUrlOverride?.startsWith("https://") ||
        canonicalUrlOverride.length > 2048)
    ) {
      throw new Error("Enter a complete HTTPS canonical URL.");
    }
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length > 120) {
      throw new Error(
        "Use lowercase letters, numbers, and single hyphens for the address.",
      );
    }
    return {
      slug,
      description: description.trim(),
      thumbnailAssetId,
      tagLabels,
      canonicalUrlOverride,
      readerThemeCode,
      wide,
    };
  }

  function review() {
    setError("");
    try {
      const values = settings();
      if (!draft.title.trim())
        throw new Error("Add a title before publishing.");
      if (!values.description)
        throw new Error("Add a description before publishing.");
      if (!projectDraft(draft).blocks.length)
        throw new Error("Add reader content before publishing.");
      setConfirmation(values);
    } catch (failure) {
      if (failure instanceof Error) setError(failure.message);
    }
  }

  return (
    <PublicationModal
      title={
        confirmation
          ? published
            ? "Promote this draft?"
            : "Publish this post?"
          : "Publishing settings"
      }
      theme={theme}
      onClose={onClose}
    >
      <form
        className={styles.body}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (confirmation) void run(() => onPublish(confirmation));
          else review();
        }}
      >
        {confirmation ? (
          <p>
            {published
              ? "The working revision replaces the current published version."
              : "The current reader preview becomes the published version."}
          </p>
        ) : (
          <>
            <label className={styles.field}>
              Description
              <textarea
                rows={3}
                maxLength={5000}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
            </label>
            <label className={styles.field}>
              Post address
              <input
                value={slug}
                onChange={(event) => setSlug(event.target.value)}
                autoCapitalize="off"
                spellCheck={false}
              />
              {published && (
                <small>
                  Save settings to move the live post to this address.
                </small>
              )}
            </label>
            <label className={styles.field}>
              Tags
              <input
                aria-label="Tags"
                value={tags}
                onChange={(event) => setTags(event.target.value)}
                placeholder="Writing, field notes"
              />
              <small>Use commas to separate up to five tags.</small>
            </label>
            <label className={styles.field}>
              Canonical URL
              <input
                aria-label="Canonical URL"
                type="url"
                value={canonical}
                onChange={(event) => setCanonical(event.target.value)}
                placeholder="https://example.com/original-post"
              />
              <small>The public post URL is the default.</small>
            </label>
            <fieldset className={styles.choices}>
              <legend>Reader theme</legend>
              <div className={styles.options}>
                {readerPalettes.map(({ key, name, colors }, index) => (
                  <label key={key}>
                    <input
                      type="radio"
                      name="reader-theme"
                      checked={readerThemeCode === index + 1}
                      onChange={() => setReaderTheme(index + 1)}
                    />
                    {name}
                    <span className={styles.swatches} aria-hidden="true">
                      {colors.map((color) => (
                        <i key={color} style={{ background: color }} />
                      ))}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset className={styles.choices}>
              <legend>Reader width</legend>
              <div className={styles.options}>
                {[false, true].map((full) => (
                  <label key={String(full)}>
                    <input
                      type="radio"
                      name="reader-width"
                      checked={wide === full}
                      onChange={() => setWide(full)}
                    />
                    {full ? "Full width" : "Standard width"}
                  </label>
                ))}
              </div>
            </fieldset>
            <label className={styles.field}>
              Thumbnail photo
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                disabled={busy}
                onChange={(event) => {
                  const photo = event.target.files?.[0];
                  if (photo)
                    void run(async () =>
                      setThumbnail(await uploadImage(photo)),
                    );
                }}
              />
            </label>
            {thumbnailAssetId && (
              <button
                type="button"
                className={styles.button}
                disabled={busy}
                onClick={() => setThumbnail(null)}
              >
                Remove thumbnail
              </button>
            )}
          </>
        )}
        {error && (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        )}
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.button}
            disabled={busy}
            onClick={confirmation ? () => setConfirmation(null) : onClose}
          >
            {confirmation ? "Back" : "Cancel"}
          </button>
          {!confirmation && onSave && (
            <button
              type="button"
              className={styles.button}
              disabled={busy}
              onClick={() => void run(() => onSave(settings()))}
            >
              Save settings
            </button>
          )}
          <button type="submit" className={styles.primary} disabled={busy}>
            {confirmation
              ? published
                ? "Confirm promotion"
                : "Confirm publish"
              : "Review publication"}
          </button>
        </div>
      </form>
    </PublicationModal>
  );
}
