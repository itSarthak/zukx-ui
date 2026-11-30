import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { Search } from "lucide-react";
import { blockAliases, blockIcons } from "./blocks/block-choices";
import { blockLabel, type BlockType } from "./blocks/block-registry";
import styles from "./canvas.module.css";

export function BlockPicker({
  anchor,
  choices,
  searchable,
  select,
  close,
}: {
  anchor: HTMLElement;
  choices: readonly BlockType[];
  searchable: boolean;
  select: (type: BlockType) => void;
  close: (restoreFocus: boolean) => void;
}) {
  const listId = useId();
  const picker = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const closePicker = useRef(close);
  const rows = useRef<(HTMLButtonElement | null)[]>([]);
  const [query, setQuery] = useState("");
  const [selection, setSelection] = useState(0);
  const words = query.trim().toLowerCase().split(/\s+/);
  const visible = choices.filter((type) => {
    const terms = (
      blockLabel(type) +
      " " +
      (blockAliases[type] ?? "")
    ).toLowerCase();
    return words.every((word) => terms.includes(word));
  });

  useLayoutEffect(() => {
    closePicker.current = close;
  }, [close]);

  useLayoutEffect(() => {
    const panel = picker.current;
    if (!panel) return;
    const position = () => {
      if (!anchor.isConnected) {
        closePicker.current(false);
        return;
      }
      const rect = anchor.getBoundingClientRect();
      const left = Math.max(
        8,
        Math.min(rect.left, window.innerWidth - panel.offsetWidth - 8),
      );
      const below = rect.bottom + 4;
      const above = rect.top - panel.offsetHeight - 4;
      const top =
        below + panel.offsetHeight > window.innerHeight - 8 && above >= 8
          ? above
          : below;
      panel.style.left = left + "px";
      panel.style.top =
        Math.max(
          8,
          Math.min(top, window.innerHeight - panel.offsetHeight - 8),
        ) + "px";
    };
    const dismiss = (event: PointerEvent) => {
      const target = event.target;
      if (
        target instanceof Node &&
        !panel.contains(target) &&
        !anchor.contains(target)
      )
        closePicker.current(false);
    };
    position();
    (searchable ? search.current : rows.current[0])?.focus({
      preventScroll: true,
    });
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(position);
    observer?.observe(panel);
    window.addEventListener("scroll", position, true);
    window.addEventListener("resize", position);
    document.addEventListener("pointerdown", dismiss);
    return () => {
      observer?.disconnect();
      window.removeEventListener("scroll", position, true);
      window.removeEventListener("resize", position);
      document.removeEventListener("pointerdown", dismiss);
    };
  }, [anchor, searchable]);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape" || (event.key === "Tab" && !searchable)) {
      event.stopPropagation();
      if (event.key === "Escape") event.preventDefault();
      close(true);
      return;
    }
    if (!visible.length) return;
    if (event.key === "Enter" && event.target === search.current) {
      event.preventDefault();
      select(visible[selection]);
      return;
    }
    if (
      event.key !== "ArrowUp" &&
      event.key !== "ArrowDown" &&
      (searchable || (event.key !== "Home" && event.key !== "End"))
    )
      return;
    event.preventDefault();
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? visible.length - 1
          : (selection + (event.key === "ArrowUp" ? -1 : 1) + visible.length) %
            visible.length;
    setSelection(next);
    if (!searchable) rows.current[next]?.focus({ preventScroll: true });
    rows.current[next]?.scrollIntoView?.({ block: "nearest" });
  }

  return (
    <div
      ref={picker}
      className={styles.blockPicker}
      data-searchable={searchable || undefined}
      role={searchable ? "dialog" : undefined}
      aria-modal={searchable ? false : undefined}
      aria-label={searchable ? "Insert block" : undefined}
      onKeyDown={onKeyDown}
      onBlur={(event) => {
        if (
          event.relatedTarget &&
          !event.currentTarget.contains(event.relatedTarget) &&
          event.relatedTarget !== anchor
        )
          close(false);
      }}
    >
      {searchable && (
        <div className={styles.blockPickerFilter}>
          <Search size={16} aria-hidden="true" />
          <input
            ref={search}
            type="search"
            aria-label="Find a block"
            aria-controls={listId}
            aria-activedescendant={
              visible.length ? listId + "-" + selection : undefined
            }
            placeholder="Find a block…"
            value={query}
            onChange={(event) => {
              setQuery(event.currentTarget.value);
              setSelection(0);
              results.current?.scrollTo?.({ top: 0 });
            }}
          />
        </div>
      )}
      <div
        ref={results}
        className={styles.blockPickerResults}
        id={listId}
        role={searchable ? "listbox" : "menu"}
        aria-label={searchable ? "Block types" : "Block styles"}
      >
        {visible.map((type, index) => {
          const Icon = blockIcons[type];
          return (
            <button
              key={type}
              id={listId + "-" + index}
              ref={(button) => {
                rows.current[index] = button;
              }}
              type="button"
              role={searchable ? "option" : "menuitem"}
              tabIndex={searchable || index !== selection ? -1 : 0}
              aria-selected={searchable ? index === selection : undefined}
              onFocus={() => setSelection(index)}
              onClick={() => select(type)}
            >
              <span className={styles.menuIcon} aria-hidden="true">
                <Icon size={16} strokeWidth={1.65} />
              </span>
              <span>{blockLabel(type)}</span>
            </button>
          );
        })}
      </div>
      {searchable && !visible.length && (
        <p role="status">No matching blocks.</p>
      )}
    </div>
  );
}
