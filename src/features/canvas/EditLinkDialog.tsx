import { useEffect, useRef, useState } from "react";
import { PublicationModal } from "@/features/publishing/PublicationModal";
import { safeHttpUrl } from "@/shared/ui/SafeEmbed";
import styles from "./canvas.module.css";

export function EditLinkDialog({
  href,
  insertAtCaret,
  apply,
  close,
}: {
  href?: string;
  insertAtCaret: boolean;
  apply: (url: string, label: string) => void;
  close: () => void;
}) {
  const [url, setUrl] = useState(href ?? "");
  const [label, setLabel] = useState("");
  const [error, setError] = useState("");
  const urlField = useRef<HTMLInputElement>(null);
  useEffect(() => {
    urlField.current?.focus();
  }, []);
  return (
    <PublicationModal
      title={href ? "Edit link" : "Insert link"}
      onClose={close}
    >
      <form
        className={styles.lifecycleBody}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const validUrl = safeHttpUrl(url.trim());
          if (validUrl) apply(validUrl, label.trim() || validUrl);
          else setError("Enter a complete HTTP or HTTPS URL.");
        }}
      >
        <label className={styles.linkField}>
          Link URL
          <input
            ref={urlField}
            type="url"
            placeholder="https://example.com"
            value={url}
            onChange={(event) => setUrl(event.currentTarget.value)}
            required
          />
        </label>
        {insertAtCaret && (
          <label className={styles.linkField}>
            Display text
            <input
              value={label}
              onChange={(event) => setLabel(event.currentTarget.value)}
            />
          </label>
        )}
        {error && <p role="alert">{error}</p>}
        <div className={styles.lifecycleActions}>
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button type="submit">Apply link</button>
        </div>
      </form>
    </PublicationModal>
  );
}
