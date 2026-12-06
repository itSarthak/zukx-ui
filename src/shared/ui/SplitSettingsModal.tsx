"use client";

import { X, type LucideIcon } from "lucide-react";
import {
  useEffect,
  useId,
  useRef,
  type FormEventHandler,
  type ReactNode,
} from "react";
import { useWorkspaceAppearance } from "@/shared/workspace-appearance";
import styles from "./split-settings-modal.module.css";

export type SplitSettingsTab<K extends string = string> = {
  key: K;
  label: string;
  icon: LucideIcon;
};

export type SplitSettingsGroup<K extends string = string> = {
  label?: string;
  items: SplitSettingsTab<K>[];
};

export function SplitSettingsModal<K extends string>({
  title,
  tablistLabel,
  groups,
  activeTab,
  onSelectTab,
  tabId,
  onClose,
  palette,
  theme,
  restoreFocusOnClose = true,
  returnFocusTo,
  railBottom,
  footer,
  onFormSubmit,
  compactBody,
  children,
  extraDialogs,
}: {
  title: string;
  tablistLabel: string;
  groups: SplitSettingsGroup<K>[];
  activeTab: K;
  onSelectTab: (key: K) => void;
  tabId: (key: K) => string;
  onClose: () => void;
  palette?: string;
  theme?: string;
  restoreFocusOnClose?: boolean;
  returnFocusTo?: HTMLElement | null;
  railBottom?: ReactNode;
  footer?: ReactNode;
  onFormSubmit?: FormEventHandler<HTMLFormElement>;
  compactBody?: ReactNode;
  children: ReactNode;
  extraDialogs?: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const tabRefs = useRef<Partial<Record<K, HTMLButtonElement | null>>>({});
  const appearance = useWorkspaceAppearance();
  const titleId = useId();
  const restore = useRef(restoreFocusOnClose);

  useEffect(() => {
    restore.current = restoreFocusOnClose;
  }, [restoreFocusOnClose]);

  useEffect(() => {
    const element = dialogRef.current;
    const trigger = returnFocusTo ?? document.activeElement;
    if (element?.showModal) element.showModal();
    else element?.setAttribute("open", "");
    return () => {
      if (element?.open) element.close?.();
      if (
        restore.current &&
        trigger instanceof HTMLElement &&
        trigger.isConnected
      ) {
        trigger.focus();
      }
    };
  }, [returnFocusTo]);

  const allTabs = groups.flatMap((group) => group.items);

  function handleTabKeyDown(
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    let nextIndex: number | null = null;
    if (event.key === "ArrowDown" || event.key === "ArrowRight") {
      nextIndex = (index + 1) % allTabs.length;
    } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
      nextIndex = (index - 1 + allTabs.length) % allTabs.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = allTabs.length - 1;
    }
    if (nextIndex !== null) {
      event.preventDefault();
      const nextKey = allTabs[nextIndex].key;
      onSelectTab(nextKey);
      tabRefs.current[nextKey]?.focus();
    }
  }

  const paneContent = (
    <>
      <div className={styles.content}>{children}</div>
      {footer && <footer className={styles.paneFooter}>{footer}</footer>}
    </>
  );

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className={compactBody ? styles.compactModal : styles.settingsModal}
      data-zukx-surface="workspace"
      data-palette={palette ?? appearance.palette}
      data-theme={theme ?? appearance.theme}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      {compactBody ? (
        <>
          <div className={styles.compactHeader}>
            <h2 id={titleId} className={styles.railTitle}>
              {title}
            </h2>
            <button
              type="button"
              className={styles.paneClose}
              aria-label="Close"
              onClick={onClose}
            >
              <X size={16} />
            </button>
          </div>
          {compactBody}
        </>
      ) : (
        <>
          <button
            type="button"
            className={styles.paneClose}
            aria-label="Close"
            onClick={onClose}
          >
            <X size={16} />
          </button>
          <div className={styles.layout}>
            <aside className={styles.rail}>
              <div className={styles.railHeader}>
                <h2 id={titleId} className={styles.railTitle}>
                  {title}
                </h2>
              </div>

              <div className={styles.navScrollWrap}>
                <div
                  className={styles.navGroups}
                  role="tablist"
                  aria-orientation="vertical"
                  aria-label={tablistLabel}
                >
                  {groups.map((group, groupIndex) => (
                    <div
                      key={group.label ?? groupIndex}
                      className={styles.navGroup}
                    >
                      {groupIndex > 0 && (
                        <hr className={styles.railDivider} aria-hidden="true" />
                      )}
                      {group.label && (
                        <span className={styles.groupLabel}>{group.label}</span>
                      )}
                      <div className={styles.groupItems}>
                        {group.items.map(({ key, label, icon: Icon }) => {
                          const selected = activeTab === key;
                          const flatIndex = allTabs.findIndex(
                            (t) => t.key === key,
                          );
                          return (
                            <button
                              key={key}
                              ref={(el) => {
                                tabRefs.current[key] = el;
                              }}
                              id={tabId(key)}
                              type="button"
                              role="tab"
                              className={styles.tab}
                              aria-selected={selected}
                              tabIndex={selected ? 0 : -1}
                              onClick={() => onSelectTab(key)}
                              onKeyDown={(event) =>
                                handleTabKeyDown(event, flatIndex)
                              }
                            >
                              <Icon size={16} aria-hidden="true" />
                              <span>{label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {railBottom && (
                <div className={styles.railBottom}>{railBottom}</div>
              )}
            </aside>

            {onFormSubmit ? (
              <form className={styles.pane} noValidate onSubmit={onFormSubmit}>
                {paneContent}
              </form>
            ) : (
              <section className={styles.pane}>{paneContent}</section>
            )}
          </div>
        </>
      )}
      {extraDialogs}
    </dialog>
  );
}
