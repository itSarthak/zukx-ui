"use client";

import { useEffect, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { Spinner } from "@/shared/ui/loading/LoadingPrimitives";
import { PublicationModal } from "@/features/publishing/PublicationModal";
import type { PostSummary } from "./posts";
import styles from "./posts.module.css";

export function DeletePostDialog({
  post,
  theme,
  onConfirm,
  onCancel,
}: {
  post: PostSummary;
  theme: string;
  onConfirm: () => Promise<boolean>;
  onCancel: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [restoreOnUnmount, setRestoreOnUnmount] = useState(true);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    cancelRef.current?.focus({ preventScroll: true });
  }, []);

  const displayTitle = post.title || "Untitled post";

  async function confirm() {
    setBusy(true);
    setRestoreOnUnmount(false);
    const ok = await onConfirm();
    if (!ok) {
      setRestoreOnUnmount(true);
      setBusy(false);
    }
  }

  return (
    <PublicationModal
      title="Delete post"
      theme={theme}
      restoreFocusOnClose={restoreOnUnmount}
      onClose={onCancel}
    >
      <div className={styles.dialogBody}>
        <p>
          Delete “{displayTitle}”? This permanently removes the draft and any
          published version in this workspace.
        </p>
        <div className={styles.dialogActions}>
          <button
            ref={cancelRef}
            type="button"
            disabled={busy}
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            type="button"
            className={styles.dangerButton}
            disabled={busy}
            aria-busy={busy || undefined}
            onClick={() => void confirm()}
          >
            {busy ? <Spinner size={15} /> : <Trash2 size={15} />}
            {busy ? "Deleting…" : "Confirm"}
          </button>
        </div>
      </div>
    </PublicationModal>
  );
}
