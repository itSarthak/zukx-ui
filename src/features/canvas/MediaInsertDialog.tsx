import { useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { trackEvent } from "@/shared/analytics/ga";
import { Spinner } from "@/shared/ui/loading/LoadingPrimitives";
import { PublicationModal } from "@/features/publishing/PublicationModal";
import { safeHttpUrl } from "@/shared/ui/SafeEmbed";
import { uploadImage } from "./BlockEditor";
import { newBlock, type Block, type BlockType } from "./blocks/block-registry";
import styles from "./canvas.module.css";

export type MediaType = Extract<
  BlockType,
  "image" | "html-embed" | "url-embed"
>;

export function isMediaType(type: BlockType): type is MediaType {
  return type === "image" || type === "html-embed" || type === "url-embed";
}

const titles = {
  image: "Insert image",
  "html-embed": "Insert HTML embed",
  "url-embed": "Insert URL embed",
};

export function MediaInsertDialog({
  kind,
  confirm,
  cancel,
}: {
  kind: MediaType;
  confirm: (block: Block) => void;
  cancel: () => void;
}) {
  const [decorative, setDecorative] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const upload = useRef<AbortController | null>(null);
  useEffect(() => () => upload.current?.abort(), []);

  function close() {
    upload.current?.abort();
    cancel();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (upload.current) return;
    const data = new FormData(event.currentTarget);
    const block = newBlock(kind);
    if (kind === "image") {
      const alt = String(data.get("alt") ?? "").trim();
      if (!file?.size) {
        setError("Choose an image file.");
        return;
      }
      if (!decorative && !alt) {
        setError("Add alternative text or mark the image as decorative.");
        return;
      }
      const controller = new AbortController();
      upload.current = controller;
      setUploading(true);
      setError("");
      try {
        const assetId = await uploadImage(file, controller.signal);
        if (!controller.signal.aborted) {
          trackEvent("media_inserted", { media_type: "image" });
          confirm({ ...block, assetId, alt, decorative });
        }
      } catch (failure) {
        if (!controller.signal.aborted) {
          const message =
            failure instanceof Error &&
            failure.message &&
            failure.message !== "Upload failed"
              ? failure.message
              : "The image couldn’t be uploaded. Choose a supported image up to 8 MB.";
          setError(message);
          toast.error(message);
        }
      } finally {
        upload.current = null;
        if (!controller.signal.aborted) setUploading(false);
      }
    } else if (kind === "url-embed") {
      const url = safeHttpUrl(String(data.get("url") ?? "").trim());
      if (!url || url.length > 2048) {
        setError("Enter a complete HTTP or HTTPS URL.");
        return;
      }
      trackEvent("media_inserted", { media_type: "url-embed" });
      confirm({ ...block, url });
    } else {
      const html = String(data.get("html") ?? "").trim();
      const height = Number(data.get("height"));
      if (!html || !Number.isInteger(height) || height < 80 || height > 1200) {
        setError("Enter HTML and a frame height between 80 and 1200 pixels.");
        return;
      }
      trackEvent("media_inserted", { media_type: "html-embed" });
      confirm({ ...block, html, height, scripts: data.has("scripts") });
    }
  }

  return (
    <PublicationModal title={titles[kind]} onClose={close}>
      <form className={styles.lifecycleBody} onSubmit={submit} noValidate>
        <fieldset className={styles.fields} disabled={uploading}>
          {kind === "image" && (
            <>
              <label className={styles.linkField}>
                Image file
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/gif,image/svg+xml"
                  onChange={(event) =>
                    setFile(event.currentTarget.files?.[0] ?? null)
                  }
                />
              </label>
              <label className={styles.linkField}>
                Alternative text
                <input name="alt" maxLength={1000} disabled={decorative} />
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={decorative}
                  onChange={(event) =>
                    setDecorative(event.currentTarget.checked)
                  }
                />{" "}
                Mark as decorative
              </label>
            </>
          )}
          {kind === "url-embed" && (
            <label className={styles.linkField}>
              Website URL
              <input
                name="url"
                type="url"
                maxLength={2048}
                placeholder="https://example.com"
              />
            </label>
          )}
          {kind === "html-embed" && (
            <>
              <label className={styles.linkField}>
                HTML source
                <textarea name="html" maxLength={100_000} rows={4} />
              </label>
              <label className={styles.linkField}>
                Frame height
                <input
                  name="height"
                  type="number"
                  min={80}
                  max={1200}
                  defaultValue={250}
                />
              </label>
              <label>
                <input name="scripts" type="checkbox" /> Allow inline scripts
              </label>
            </>
          )}
        </fieldset>
        {error && <p role="alert">{error}</p>}
        <div className={styles.lifecycleActions}>
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button
            type="submit"
            disabled={uploading}
            aria-busy={uploading || undefined}
          >
            {uploading ? (
              <>
                <Spinner size={13} /> Uploading…
              </>
            ) : (
              titles[kind]
            )}
          </button>
        </div>
      </form>
    </PublicationModal>
  );
}
