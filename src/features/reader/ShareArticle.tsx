"use client";

import { useState } from "react";
import { Link2 } from "lucide-react";
import styles from "./reader.module.css";

export function ShareArticle({ path }: { path: string }) {
  const [message, setMessage] = useState("");
  const [fallback, setFallback] = useState("");
  return (
    <div>
      <button
        type="button"
        className={styles.readerReturn}
        onClick={async () => {
          const url = new URL(path, window.location.origin).href;
          try {
            await navigator.clipboard.writeText(url);
            setMessage("Link copied");
          } catch {
            setFallback(url);
          }
        }}
      >
        <Link2 size={15} /> Copy link
      </button>
      {message && <span role="status">{message}</span>}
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
