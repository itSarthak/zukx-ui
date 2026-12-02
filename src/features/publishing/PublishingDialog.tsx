"use client";

import { useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";
import {
  Eye,
  FileText,
  Globe,
  ImagePlus,
  Palette,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import Image from "next/image";
import type { Draft } from "@/features/canvas/canvas-store";
import { uploadImage } from "@/features/canvas/BlockEditor";
import { Spinner, UploadOverlay } from "@/shared/ui/loading/LoadingPrimitives";
import { imagePath } from "@/features/reader/reader-links";
import { projectDraft } from "@/shared/reader/project-draft";
import { playDeleteSound } from "@/shared/sound";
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

type TabKey = "details" | "appearance" | "address";

const tabs: { key: TabKey; label: string; icon: typeof FileText }[] = [
  { key: "details", label: "Details", icon: FileText },
  { key: "appearance", label: "Appearance", icon: Palette },
  { key: "address", label: "Address & SEO", icon: Globe },
];

class TabValidationError extends Error {
  readonly tab: TabKey;
  constructor(message: string, tab: TabKey) {
    super(message);
    this.tab = tab;
  }
}

export function PublishingDialog({
  draft,
  suggestedSlug,
  theme,
  published = false,
  onPublish,
  onSave,
  onClose,
  returnFocusTo,
}: {
  draft: Draft;
  suggestedSlug: string;
  theme?: string;
  published?: boolean;
  onPublish: (settings: PublishingSettings) => Promise<void>;
  onSave?: (settings: PublishingSettings) => Promise<void>;
  onClose: () => void;
  returnFocusTo?: HTMLElement | null;
}) {
  const [activeTab, setActiveTab] = useState<TabKey>("details");
  const [slug, setSlug] = useState(suggestedSlug);
  const [description, setDescription] = useState(draft.description ?? "");
  const [thumbnailAssetId, setThumbnail] = useState(
    draft.thumbnailAssetId ?? null,
  );
  const [tags, setTags] = useState(draft.tagLabels?.join(", ") ?? "");
  const [canonical, setCanonical] = useState(draft.canonicalUrlOverride ?? "");
  const [readerThemeCode, setReaderTheme] = useState(
    draft.readerThemeCode ?? 2,
  );
  const [wide, setWide] = useState(draft.wide ?? false);
  const [confirmation, setConfirmation] = useState<PublishingSettings | null>(
    null,
  );
  const [viewingThumb, setViewingThumb] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploadingThumb, setUploadingThumb] = useState(false);

  const baseId = useId();
  const tabRefs = useRef<Partial<Record<TabKey, HTMLButtonElement | null>>>({});
  const thumbInputRef = useRef<HTMLInputElement>(null);
  const viewerRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!viewingThumb) return;
    const el = viewerRef.current;
    if (el?.showModal) el.showModal();
    else el?.setAttribute("open", "");
    return () => {
      if (el?.open) el.close?.();
    };
  }, [viewingThumb]);

  function showFailure(failure: unknown, fallback: string) {
    if (failure instanceof TabValidationError) {
      setActiveTab(failure.tab);
      setError(failure.message);
      toast.error(failure.message);
      return;
    }
    const message =
      failure instanceof Error &&
      failure.message &&
      failure.message !== "Upload failed"
        ? failure.message
        : fallback;
    setError(message);
    toast.error(message);
  }

  async function run(
    action: () => Promise<void>,
    fallback = "The settings could not be saved.",
  ) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (failure) {
      showFailure(failure, fallback);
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
    if (tagLabels.length > 5) {
      throw new TabValidationError("Use up to five tags.", "details");
    }
    if (tagLabels.some((tag) => tag.length > 80)) {
      throw new TabValidationError(
        "Keep each tag under 81 characters.",
        "details",
      );
    }
    const address = canonical.trim();
    const canonicalUrlOverride = address ? safeHttpUrl(address) : null;
    if (
      address &&
      (!address.startsWith("https://") ||
        !canonicalUrlOverride?.startsWith("https://") ||
        canonicalUrlOverride.length > 2048)
    ) {
      throw new TabValidationError(
        "Enter a complete HTTPS canonical URL.",
        "address",
      );
    }
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length > 120) {
      throw new TabValidationError(
        "Use lowercase letters, numbers, and single hyphens for the address.",
        "address",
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
      if (!values.description) {
        throw new TabValidationError(
          "Add a description before publishing.",
          "details",
        );
      }
      if (!projectDraft(draft).blocks.length)
        throw new Error("Add reader content before publishing.");
      const missingAltIndex = draft.blocks.findIndex(
        (block) =>
          block.type === "image" &&
          block.assetId &&
          !block.decorative &&
          !block.alt?.trim(),
      );
      if (missingAltIndex !== -1) {
        throw new Error(
          `Image block #${missingAltIndex + 1} is missing alternative text. Add alt text or mark it as decorative before publishing.`,
        );
      }
      setConfirmation(values);
    } catch (failure) {
      showFailure(failure, "The settings could not be saved.");
    }
  }

  function selectTab(key: TabKey, focusTab = false) {
    setActiveTab(key);
    setError("");
    if (focusTab) tabRefs.current[key]?.focus();
  }

  function handleTabKeyDown(
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    let nextIndex: number | null = null;
    if (event.key === "ArrowDown" || event.key === "ArrowRight") {
      nextIndex = (index + 1) % tabs.length;
    } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
      nextIndex = (index - 1 + tabs.length) % tabs.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = tabs.length - 1;
    }
    if (nextIndex !== null) {
      event.preventDefault();
      selectTab(tabs[nextIndex].key, true);
    }
  }

  const tabId = (key: TabKey) => `${baseId}-tab-${key}`;
  const selectedPalette = readerPalettes[readerThemeCode - 1]?.name ?? "Mono";

  return (
    <PublicationModal
      title={
        confirmation
          ? published
            ? "Promote this draft?"
            : "Publish this post?"
          : "Publishing settings"
      }
      className={confirmation ? undefined : styles.publishingModal}
      theme={theme}
      onClose={onClose}
      returnFocusTo={returnFocusTo}
    >
      {confirmation ? (
        <form
          className={styles.body}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void run(() => onPublish(confirmation));
          }}
        >
          <p>
            {published
              ? "The working revision replaces the current published version."
              : "The current reader preview becomes the published version."}
          </p>
          <dl className={styles.confirmFacts}>
            <dt>Address</dt>
            <dd>/{confirmation.slug}</dd>
            <dt>Appearance</dt>
            <dd>
              {selectedPalette} ·{" "}
              {confirmation.wide ? "Full width" : "Standard width"}
            </dd>
            {confirmation.tagLabels && confirmation.tagLabels.length > 0 && (
              <>
                <dt>Tags</dt>
                <dd>{confirmation.tagLabels.join(", ")}</dd>
              </>
            )}
          </dl>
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
              onClick={() => setConfirmation(null)}
            >
              Back
            </button>
            <button
              type="submit"
              className={styles.primary}
              data-zukx-shimmer=""
              disabled={busy}
              aria-busy={busy || undefined}
            >
              {busy ? (
                <>
                  <Spinner size={14} />{" "}
                  {published ? "Promoting…" : "Publishing…"}
                </>
              ) : published ? (
                "Confirm promotion"
              ) : (
                "Confirm publish"
              )}
            </button>
          </div>
        </form>
      ) : (
        <form
          className={styles.splitForm}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            review();
          }}
        >
          <div className={styles.splitLayout}>
            <div
              className={styles.rail}
              role="tablist"
              aria-orientation="vertical"
              aria-label="Publishing sections"
            >
              {tabs.map(({ key, label, icon: Icon }, index) => {
                const selected = activeTab === key;
                return (
                  <button
                    key={key}
                    ref={(el) => {
                      tabRefs.current[key] = el;
                    }}
                    id={tabId(key)}
                    type="button"
                    role="tab"
                    className={styles.tab}
                    aria-selected={selected}
                    tabIndex={selected ? 0 : -1}
                    onClick={() => selectTab(key)}
                    onKeyDown={(event) => handleTabKeyDown(event, index)}
                  >
                    <Icon size={16} aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            <div className={styles.splitContent}>
              <div
                role="tabpanel"
                aria-labelledby={tabId("details")}
                hidden={activeTab !== "details"}
              >
                <div className={styles.panelBody}>
                  <div className={styles.panelHeader}>
                    <h3>Details</h3>
                    <p>
                      Set the summary, tags, and cover thumbnail shown on your
                      wall and in previews.
                    </p>
                  </div>

                  <label className={styles.field}>
                    Description
                    <textarea
                      rows={3}
                      maxLength={5000}
                      value={description}
                      onChange={(event) => setDescription(event.target.value)}
                      placeholder="Write a concise summary for readers…"
                    />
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

                  <div className={styles.group}>
                    <span className={styles.groupLabel}>Thumbnail photo</span>
                    <div
                      className={styles.thumbCard}
                      data-empty={!thumbnailAssetId || undefined}
                    >
                      <input
                        ref={thumbInputRef}
                        className={styles.srFileInput}
                        type="file"
                        aria-label="Thumbnail photo"
                        accept="image/png,image/jpeg,image/gif"
                        disabled={busy}
                        onChange={(event) => {
                          const photo = event.target.files?.[0];
                          if (photo) {
                            setUploadingThumb(true);
                            void run(async () => {
                              try {
                                setThumbnail(await uploadImage(photo));
                              } finally {
                                setUploadingThumb(false);
                              }
                            }, "The thumbnail couldn’t be uploaded. Choose a PNG, JPEG, or GIF up to 8 MB.");
                          }
                          event.target.value = "";
                        }}
                      />
                      {uploadingThumb && <UploadOverlay label="Uploading…" />}
                      {thumbnailAssetId ? (
                        <>
                          <Image
                            unoptimized
                            className={styles.thumbImg}
                            src={imagePath(thumbnailAssetId, true)}
                            alt="Post thumbnail preview"
                            width={600}
                            height={320}
                          />
                          <div className={styles.thumbOverlay}>
                            <button
                              type="button"
                              className={styles.iconPill}
                              aria-label="Edit thumbnail"
                              title="Edit thumbnail"
                              disabled={busy}
                              onClick={() => thumbInputRef.current?.click()}
                            >
                              <Pencil size={14} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              className={styles.iconPill}
                              aria-label="View thumbnail"
                              title="View thumbnail"
                              onClick={() => setViewingThumb(true)}
                            >
                              <Eye size={14} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              className={styles.iconPill}
                              aria-label="Remove thumbnail"
                              title="Remove thumbnail"
                              disabled={busy}
                              onClick={() => {
                                setThumbnail(null);
                                playDeleteSound();
                              }}
                            >
                              <Trash2 size={14} aria-hidden="true" />
                            </button>
                          </div>
                        </>
                      ) : (
                        <button
                          type="button"
                          className={styles.thumbEmptyButton}
                          disabled={busy}
                          onClick={() => thumbInputRef.current?.click()}
                        >
                          <ImagePlus size={18} aria-hidden="true" />
                          <span>Upload cover thumbnail</span>
                          <small>PNG, JPEG, WebP, or GIF</small>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div
                role="tabpanel"
                aria-labelledby={tabId("appearance")}
                hidden={activeTab !== "appearance"}
              >
                <div className={styles.panelBody}>
                  <div className={styles.panelHeader}>
                    <h3>Appearance</h3>
                    <p>
                      Choose the color palette and column width for this article
                      in the reader.
                    </p>
                  </div>

                  <fieldset className={styles.group}>
                    <legend>Reader theme</legend>
                    <div className={styles.choiceGrid}>
                      {readerPalettes.map(({ key, name, colors }, index) => (
                        <label key={key} className={styles.choiceCard}>
                          <input
                            type="radio"
                            name="reader-theme"
                            checked={readerThemeCode === index + 1}
                            onChange={() => setReaderTheme(index + 1)}
                          />
                          <span>{name}</span>
                          <span className={styles.swatches} aria-hidden="true">
                            {colors.map((color) => (
                              <i key={color} style={{ background: color }} />
                            ))}
                          </span>
                        </label>
                      ))}
                    </div>
                  </fieldset>

                  <fieldset className={styles.group}>
                    <legend>Reader width</legend>
                    <div className={styles.choiceGrid}>
                      {[false, true].map((full) => (
                        <label key={String(full)} className={styles.choiceCard}>
                          <input
                            type="radio"
                            name="reader-width"
                            checked={wide === full}
                            onChange={() => setWide(full)}
                          />
                          <span className={styles.choiceStack}>
                            <span>
                              {full ? "Full width" : "Standard width"}
                            </span>
                            <small>
                              {full
                                ? "Edge-to-edge layout"
                                : "Focused reading column"}
                            </small>
                          </span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                </div>
              </div>

              <div
                role="tabpanel"
                aria-labelledby={tabId("address")}
                hidden={activeTab !== "address"}
              >
                <div className={styles.panelBody}>
                  <div className={styles.panelHeader}>
                    <h3>Address & SEO</h3>
                    <p>
                      Configure the public post address and canonical URL for
                      search engines.
                    </p>
                  </div>

                  <label className={styles.field}>
                    Post address
                    <input
                      value={slug}
                      onChange={(event) => setSlug(event.target.value)}
                      autoCapitalize="off"
                      spellCheck={false}
                    />
                    {published ? (
                      <small>
                        Save settings to move the live post to this address.
                      </small>
                    ) : (
                      <small>
                        Use lowercase letters, numbers, and hyphens.
                      </small>
                    )}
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
                </div>
              </div>
            </div>
          </div>

          <div className={styles.splitFooter}>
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
                onClick={onClose}
              >
                Cancel
              </button>
              {onSave && (
                <button
                  type="button"
                  className={styles.button}
                  disabled={busy}
                  aria-busy={busy && !uploadingThumb ? true : undefined}
                  onClick={() => {
                    try {
                      const values = settings();
                      void run(() => onSave(values));
                    } catch (failure) {
                      showFailure(failure, "The settings could not be saved.");
                    }
                  }}
                >
                  {busy && !uploadingThumb ? (
                    <>
                      <Spinner size={13} /> Saving…
                    </>
                  ) : (
                    "Save settings"
                  )}
                </button>
              )}
              <button
                type="submit"
                className={styles.primary}
                data-zukx-shimmer=""
                disabled={busy}
              >
                Review publication
              </button>
            </div>
          </div>
        </form>
      )}

      {viewingThumb && thumbnailAssetId && (
        <dialog
          ref={viewerRef}
          className={styles.viewerDialog}
          aria-labelledby={`${baseId}-thumb-viewer-title`}
          onClose={() => setViewingThumb(false)}
          onCancel={(event) => {
            event.preventDefault();
            setViewingThumb(false);
          }}
        >
          <div className={styles.viewerHeader}>
            <h2 id={`${baseId}-thumb-viewer-title`}>Thumbnail photo</h2>
            <button
              type="button"
              className={styles.close}
              aria-label="Close image preview"
              onClick={() => setViewingThumb(false)}
            >
              <X size={17} />
            </button>
          </div>
          <Image
            unoptimized
            className={styles.viewerImg}
            src={imagePath(thumbnailAssetId, true)}
            alt="Post thumbnail"
            width={900}
            height={500}
          />
        </dialog>
      )}
    </PublicationModal>
  );
}
