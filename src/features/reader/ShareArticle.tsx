"use client";

import { useState } from "react";
import { Link2 } from "lucide-react";
import { toast } from "sonner";
import { trackEvent } from "@/shared/analytics/ga";
import styles from "./reader.module.css";

export function ShareArticle({ path }: { path: string }) {
  const [fallback, setFallback] = useState("");
  return (
    <div className={styles.shareArticle}>
      <button
        type="button"
        className={styles.readerReturn}
        onClick={async () => {
          const url = new URL(path, window.location.origin).href;
          try {
            await navigator.clipboard.writeText(url);
            trackEvent("share_clicked", { method: "copy_link" });
            toast.success("Link copied");
          } catch {
            setFallback(url);
            toast.warning(
              "Clipboard unavailable. Copy the article link below.",
            );
          }
        }}
      >
        <Link2 size={15} /> Copy link
      </button>
      {fallback && (
        <label className={styles.shareLink}>
          Article link
          <input
            value={fallback}
            readOnly
            ref={(input) => {
              if (input) {
                input.focus();
                input.select();
              }
            }}
          />
        </label>
      )}
    </div>
  );
}
