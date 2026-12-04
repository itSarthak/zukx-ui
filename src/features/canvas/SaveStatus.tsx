import type { SaveStatus as Status } from "./persistence/draft-save";
import loadingStyles from "@/shared/ui/loading/loading.module.css";
import styles from "./canvas.module.css";

const label: Record<Status, string> = {
  saved: "Saved",
  pending: "Unsaved changes",
  saving: "Saving…",
  failed: "Save failed",
  conflict: "Newer draft available",
  recovery: "Recoverable edits",
};

export function SaveStatus({
  status,
  retry,
  retryAttempt = 0,
  retryExhausted = false,
  validationError = null,
}: {
  status: Status;
  retry: () => void;
  retryAttempt?: number;
  retryExhausted?: boolean;
  validationError?: string | null;
}) {
  const statusText =
    status === "pending" && validationError
      ? "Needs image alt text"
      : status === "failed"
        ? retryExhausted
          ? "Save failed (4 attempts)"
          : retryAttempt > 0
            ? `Retrying (${retryAttempt}/4)…`
            : label[status]
        : label[status];

  return (
    <span
      className={styles.saveIndicator}
      data-save={status}
      title={validationError ?? undefined}
    >
      {status === "saving" && (
        <span className={loadingStyles.pulseDot} aria-hidden="true" />
      )}
      <span role="status">{statusText}</span>
      {status === "failed" && (
        <button type="button" onClick={retry}>
          Retry
        </button>
      )}
    </span>
  );
}
