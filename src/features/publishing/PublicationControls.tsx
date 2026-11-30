"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Upload } from "lucide-react";
import type { Draft } from "@/features/canvas/canvas-store";
import type { DraftSaver } from "@/features/canvas/persistence/draft-save";
import { projectDraft, readerHasChanges } from "@/shared/reader/project-draft";
import { PreviewButton, ReaderPreview } from "./ReaderPreview";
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
  const [message, setMessage] = useState("");
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [manual, setManual] = useState(false);
  const menu = useRef<HTMLDetailsElement>(null);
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

  async function settings() {
    if (menu.current) menu.current.open = false;
    try {
      const slug =
        (published ? live?.slug : null) ?? (await suggestSlug(id, draft.title));
      setSuggested(slug);
    } catch {
      if (published) {
        setMessage("The published address could not be loaded. Try again.");
      } else {
        setSuggested(slugFromTitle(draft.title));
      }
    }
  }

  async function showLive() {
    try {
      const latest = await load();
      if (latest) {
        setLive(latest);
        setPreview("live");
      } else setMessage("The published version is no longer available.");
    } catch {
      setMessage("The published version could not be loaded. Try again.");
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
      const snapshot = await writePublication(
        id,
        saver.state.revision,
        slug,
        move,
      );
      statusRef.current?.abort();
      saver.acknowledgePublication(snapshot.revision);
      setLive(snapshot);
      setShareUrl(snapshot.publicUrl);
      setMessage(
        move
          ? "Post address updated"
          : published
            ? "Published version updated"
            : "Post published",
      );
      if (snapshot.privateAccount)
        setMessage(
          move
            ? "Post address updated. Your account is private."
            : "Published. Your account is private.",
        );
    } else {
      setShareUrl(null);
      setMessage("Publishing settings saved");
    }
    setManual(false);
    setSuggested(null);
  }

  return (
    <div className={styles.controls}>
      {pending && (
        <button
          type="button"
          className={styles.pending}
          onClick={() => void showLive()}
          title="View published snapshot"
        >
          Unpublished changes
        </button>
      )}
      <PreviewButton
        previewing={preview !== null}
        article={working}
        theme={theme}
        onOpen={() => setPreview("working")}
      />
      <button
        type="button"
        className={styles.primary}
        disabled={readOnly}
        onClick={() => void settings()}
      >
        <Upload size={16} />
        <span>{published ? "Promote draft" : "Publish"}</span>
      </button>
      <details className={styles.menu} ref={menu}>
        <summary aria-label="Publication actions">···</summary>
        <div>
          <button
            type="button"
            disabled={readOnly}
            onClick={() => void settings()}
          >
            Publishing settings
          </button>
          <button
            type="button"
            onClick={() => {
              if (menu.current) menu.current.open = false;
              setPreview("print");
            }}
          >
            Print
          </button>
          {published && (
            <button
              type="button"
              onClick={() => {
                if (menu.current) menu.current.open = false;
                void showLive();
              }}
            >
              Published snapshot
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
          onClose={() => setPreview(null)}
        />
      )}
      {suggested !== null && (
        <PublishingDialog
          draft={draft}
          suggestedSlug={suggested}
          theme={theme}
          published={published}
          onClose={() => setSuggested(null)}
          onPublish={(settings) => saveSettings(settings, true)}
          onSave={(settings) => saveSettings(settings, false)}
        />
      )}
      {message && (
        <div className={styles.toast}>
          <span role="status">{message}</span>
          {shareUrl && (
            <button
              className={styles.button}
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(shareUrl);
                  setMessage("Link copied");
                } catch {
                  setManual(true);
                }
              }}
            >
              Copy link
            </button>
          )}
          {manual && shareUrl && (
            <label className={styles.field}>
              Link
              <input
                readOnly
                value={shareUrl}
                onFocus={(event) => event.target.select()}
                ref={(input) => {
                  input?.focus();
                }}
              />
            </label>
          )}
          <button
            className={styles.close}
            type="button"
            aria-label="Dismiss notification"
            onClick={() => {
              setMessage("");
              setShareUrl(null);
              setManual(false);
            }}
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}
