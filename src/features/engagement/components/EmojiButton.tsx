"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Smile } from "lucide-react";
import styles from "./EmojiButton.module.css";

const DATA_SOURCE = "/emoji/en.json";

/**
 * Opens an emoji picker beside a composer. The picker element and its dataset load on first
 * open, so the article's initial bundle and network stay untouched; the dataset is self-hosted.
 */
export function EmojiButton({
  onPick,
  disabled = false,
}: {
  onPick: (emoji: string) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const pick = useRef(onPick);
  useEffect(() => {
    pick.current = onPick;
  });

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let picker: HTMLElement | null = null;
    const choose = (event: Event) => {
      const unicode = (event as CustomEvent<{ unicode?: string }>).detail
        ?.unicode;
      if (unicode) pick.current(unicode);
      setOpen(false);
      button.current?.focus();
    };
    import("emoji-picker-element")
      .then(() => {
        if (cancelled || !host.current) return;
        picker = document.createElement("emoji-picker");
        picker.setAttribute("data-source", DATA_SOURCE);
        picker.addEventListener("emoji-click", choose);
        host.current.replaceChildren(picker);
      })
      .catch(() => setFailed(true));

    const dismiss = (event: Event) => {
      if (
        event instanceof KeyboardEvent
          ? event.key === "Escape"
          : !host.current?.contains(event.target as Node) &&
            !button.current?.contains(event.target as Node)
      ) {
        setOpen(false);
        if (event instanceof KeyboardEvent) button.current?.focus();
      }
    };
    document.addEventListener("keydown", dismiss);
    document.addEventListener("pointerdown", dismiss);
    return () => {
      cancelled = true;
      picker?.removeEventListener("emoji-click", choose);
      document.removeEventListener("keydown", dismiss);
      document.removeEventListener("pointerdown", dismiss);
    };
  }, [open]);

  return (
    <span className={styles.wrap}>
      <button
        ref={button}
        type="button"
        className={styles.trigger}
        aria-label="Add emoji"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        disabled={disabled}
        onClick={() => {
          setFailed(false);
          setOpen((current) => !current);
        }}
      >
        <Smile size={16} aria-hidden="true" />
      </button>
      {open && (
        <div
          id={panelId}
          className={styles.popover}
          role="dialog"
          aria-label="Emoji picker"
        >
          <div ref={host} className={styles.host} />
          {failed && (
            <p className={styles.error} role="status">
              Emoji are unavailable right now.
            </p>
          )}
        </div>
      )}
    </span>
  );
}
