"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { useWorkspaceAppearance } from "@/shared/workspace-appearance";
import styles from "./publishing.module.css";

export function PublicationModal({
  title,
  className,
  palette,
  theme,
  wide,
  restoreFocusOnClose = true,
  returnFocusTo,
  onClose,
  children,
  actions,
}: {
  title: string;
  className?: string;
  palette?: string;
  theme?: string;
  wide?: boolean;
  restoreFocusOnClose?: boolean;
  returnFocusTo?: HTMLElement | null;
  onClose: () => void;
  children: ReactNode;
  actions?: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const appearance = useWorkspaceAppearance();
  const id = useId();
  const restore = useRef(restoreFocusOnClose);
  useEffect(() => {
    restore.current = restoreFocusOnClose;
  }, [restoreFocusOnClose]);
  useEffect(() => {
    const element = dialog.current;
    const trigger = returnFocusTo ?? document.activeElement;
    if (element?.showModal) element.showModal();
    else element?.setAttribute("open", "");
    return () => {
      if (element?.open) element.close?.();
      if (
        restore.current &&
        trigger instanceof HTMLElement &&
        trigger.isConnected
      )
        trigger.focus();
    };
  }, [returnFocusTo]);
  return (
    <dialog
      ref={dialog}
      aria-labelledby={id}
      className={[styles.dialog, className].filter(Boolean).join(" ")}
      data-zukx-surface="workspace"
      data-palette={palette ?? appearance.palette}
      data-theme={theme ?? appearance.theme}
      data-wide={wide || undefined}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        onClose();
      }}
    >
      <div className={styles.header}>
        <h2 id={id}>{title}</h2>
        <div className={styles.headerActions}>
          {actions}
          <button
            type="button"
            className={styles.close}
            aria-label="Close"
            onClick={onClose}
          >
            <X size={17} />
          </button>
        </div>
      </div>
      {children}
    </dialog>
  );
}
