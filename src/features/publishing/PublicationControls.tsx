"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Clock,
  Ellipsis,
  Globe,
  Printer,
  SlidersHorizontal,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { trackEvent } from "@/shared/analytics/ga";
import { Spinner } from "@/shared/ui/loading/LoadingPrimitives";
import type { Draft } from "@/features/canvas/canvas-store";
import type { DraftSaver } from "@/features/canvas/persistence/draft-save";
import { projectDraft, readerHasChanges } from "@/shared/reader/project-draft";
import { playPublishSound, prepareAudio } from "@/shared/sound";
import { PreviewButton, ReaderPreview } from "./ReaderPreview";
import { PublicationModal } from "./PublicationModal";
import { PublishingDialog, type PublishingSettings } from "./PublishingDialog";
import {
  readPublication,
  slugFromTitle,
  suggestSlug,
  writePublication,
  type LivePublication,
} from "./publication-client";
import styles from "./publishing.module.css";

export function PublicationControls({
  id,
  previewLive = false,
  openPublish = false,
  revision,
  status,
  draft,
  theme,
  readOnly,
  saver,
  updateDraft,
}: {
  id: string;
  previewLive?: boolean;
  openPublish?: boolean;
  revision: number;
  status?: string;
  draft: Draft;
  theme: string;
  readOnly: boolean;
  saver: DraftSaver;
  updateDraft: (settings: Partial<Draft>) => void;
}) {
  const [preview, setPreview] = useState<"working" | "live" | "print" | null>(
    previewLive ? "live" : null,
  );
  const [suggested, setSuggested] = useState<string | null>(null);
  const [live, setLive] = useState<LivePublication | null>(null);
  const [manualLink, setManualLink] = useState<string | null>(null);
  const [openingSettings, setOpeningSettings] = useState(false);
  const [openingLive, setOpeningLive] = useState(false);
  const menu = useRef<HTMLDetailsElement>(null);
  const [dialogOpener, setDialogOpener] = useState<HTMLElement | null>(null);
  const published = status === "published";
  const statusRef = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    statusRef.current?.abort();
    const controller = new AbortController();
    statusRef.current = controller;
    try {
      const snapshot = await readPublication(id, controller.signal);
      return controller.signal.aborted ? null : snapshot;
    } catch (failure) {
      if (!controller.signal.aborted) throw failure;
      return null;
    }
  }, [id]);

  const openedPublish = useRef(false);
  useEffect(() => {
    if (status !== "published") return;
    void load()
      .then((snapshot) => {
        if (snapshot) setLive(snapshot);
      })
      .catch(() => {});
    return () => statusRef.current?.abort();
  }, [load, revision, status]);

  useEffect(() => {
    if (!openPublish || readOnly || openedPublish.current) return;
    openedPublish.current = true;
    void settings();
  });

  const activeLive = status === "published" ? live : null;
  const working = projectDraft(draft);
  const pending =
    published && activeLive && readerHasChanges(draft, activeLive.document);

  async function copyShareUrl(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copied");
    } catch {
      setManualLink(url);
      toast.warning("Clipboard unavailable. Copy the link from the dialog.");
    }
  }

  function closePublicationMenu() {
    const details = menu.current;
    if (!details) return null;
    details.open = false;
    const trigger = details.querySelector("summary");
    trigger?.focus();
    return trigger;
  }

  async function settings(opener: HTMLElement | null = null) {
    if (openingSettings) return;
    setOpeningSettings(true);
    try {
      const slug =
        (published ? live?.slug : null) ?? (await suggestSlug(id, draft.title));
      setDialogOpener(opener);
      setSuggested(slug);
    } catch {
      if (published) {
        toast.error("The published address could not be loaded. Try again.");
      } else {
        setDialogOpener(opener);
        setSuggested(slugFromTitle(draft.title));
      }
    } finally {
      setOpeningSettings(false);
    }
  }

  async function showLive(opener: HTMLElement | null = null) {
    if (openingLive) return;
    setOpeningLive(true);
    try {
      const latest = await load();
      if (latest) {
        setLive(latest);
        setDialogOpener(opener);
        setPreview("live");
      } else {
        toast.warning("The published version is no longer available.");
      }
    } catch {
      toast.error("The published version could not be loaded. Try again.");
    } finally {
      setOpeningLive(false);
    }
  }

  async function saveSettings(
    { slug, ...options }: PublishingSettings,
    publish: boolean,
  ) {
    if (published && publish && slug !== suggested) {
      throw new Error(
        "Save settings to move the live address before promoting the draft.",
      );
    }
    updateDraft(options);
    if (!(await saver.flush()) || saver.dirty) {
      throw new Error("Save the working draft before continuing.");
    }
    const move = published && slug !== suggested;
    if (publish || move) {
      const readyAudio = prepareAudio();
      const snapshot = await writePublication(
        id,
        saver.state.revision,
        slug,
        move,
      );
      statusRef.current?.abort();
      saver.acknowledgePublication(snapshot.revision);
      setLive(snapshot);
      trackEvent("post_published", {
        is_update: published,
        moved_slug: move,
        reader_theme: options.readerThemeCode,
        wide: options.wide,
        tag_count: options.tagLabels?.length ?? 0,
        has_thumbnail: Boolean(options.thumbnailAssetId),
      });
      playPublishSound(readyAudio);
      const publicUrl = snapshot.publicUrl;
      const copyOptions = publicUrl
        ? {
            action: {
              label: "Copy link",
              onClick: () => {
                void copyShareUrl(publicUrl);
              },
            },
          }
        : undefined;
      if (snapshot.privateAccount) {
        toast.warning(
          move
            ? "Post address updated. Your account is private."
            : "Published. Your account is private.",
          copyOptions,
        );
      } else {
        toast.success(
          move
            ? "Post address updated"
            : published
              ? "Published version updated"
              : "Post published",
          copyOptions,
        );
      }
    } else {
      toast.success("Publishing settings saved");
    }
    setManualLink(null);
    setSuggested(null);
  }

  return (
    <div className={styles.controls}>
      {pending && (
        <button
          type="button"
          className={styles.pending}
          disabled={openingLive}
          aria-busy={openingLive || undefined}
          onClick={() => void showLive()}
          title="View published snapshot"
        >
          {openingLive ? (
            <Spinner size={13} />
          ) : (
            <Clock size={14} aria-hidden="true" />
          )}
          <span>Unpublished changes</span>
        </button>
      )}
      <PreviewButton
        previewing={preview !== null}
        article={working}
        theme={theme}
        onOpen={() => {
          setDialogOpener(null);
          setPreview("working");
        }}
      />
      <button
        type="button"
        className={styles.primary}
        data-tour="canvas-publish"
        data-zukx-shimmer=""
        disabled={readOnly || openingSettings}
        aria-busy={openingSettings || undefined}
        onClick={() => void settings()}
      >
        {openingSettings ? <Spinner size={15} /> : <Upload size={16} />}
        <span>{published ? "Promote draft" : "Publish"}</span>
      </button>
      <details className={styles.menu} ref={menu}>
        <summary aria-label="Publication actions">
          <Ellipsis size={16} aria-hidden="true" />
        </summary>
        <div>
          <button
            type="button"
            disabled={readOnly}
            onClick={() => void settings(closePublicationMenu())}
          >
            <span className={styles.menuIcon} aria-hidden="true">
              <SlidersHorizontal size={14} />
            </span>
            <span>Publishing settings</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setDialogOpener(closePublicationMenu());
              setPreview("print");
            }}
          >
            <span className={styles.menuIcon} aria-hidden="true">
              <Printer size={14} />
            </span>
            <span>Print</span>
          </button>
          {published && (
            <button
              type="button"
              onClick={() => {
                void showLive(closePublicationMenu());
              }}
            >
              <span className={styles.menuIcon} aria-hidden="true">
                <Globe size={14} />
              </span>
              <span>Published snapshot</span>
            </button>
          )}
        </div>
      </details>
      {preview && (preview !== "live" || (published && activeLive)) && (
        <ReaderPreview
          article={
            preview === "live" && activeLive ? activeLive.document : working
          }
          live={preview === "live"}
          printOnOpen={preview === "print"}
          theme={theme}
          returnFocusTo={dialogOpener}
          onClose={() => setPreview(null)}
        />
      )}
      {suggested !== null && (
        <PublishingDialog
          draft={draft}
          suggestedSlug={suggested}
          theme={theme}
          published={published}
          returnFocusTo={dialogOpener}
          onClose={() => setSuggested(null)}
          onPublish={(settings) => saveSettings(settings, true)}
          onSave={(settings) => saveSettings(settings, false)}
        />
      )}
      {manualLink && (
        <PublicationModal
          title="Copy link"
          theme={theme}
          onClose={() => setManualLink(null)}
        >
          <div className={styles.body}>
            <label className={styles.field}>
              Link
              <input
                value={manualLink}
                readOnly
                onFocus={(event) => event.currentTarget.select()}
                ref={(input) => {
                  input?.focus();
                }}
              />
            </label>
          </div>
        </PublicationModal>
      )}
    </div>
  );
}
