import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  ChevronDown,
  Code2,
  Italic,
  Link2,
  List,
  ListOrdered,
  Plus,
  Redo2,
  Underline,
  Undo2,
} from "lucide-react";
import { blockLabel, type Block } from "./blocks/block-registry";
import { isTextStyle } from "./blocks/block-choices";
import type { Format } from "./selection-format";
import styles from "./canvas.module.css";

const marks = [
  ["strong", "Bold", Bold],
  ["em", "Italic", Italic],
  ["u", "Underline", Underline],
  ["code", "Inline code", Code2],
  ["a", "Link", Link2],
] as const;

export function InlineFormatButtons({
  format,
  disabled,
  activeFormats,
}: {
  format: (tag: Format) => void;
  disabled?: boolean;
  activeFormats?: ReadonlySet<Format>;
}) {
  return marks.map(([tag, label, Icon]) => (
    <button
      key={tag}
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={activeFormats?.has(tag) ?? false}
      disabled={disabled}
      onPointerDown={(event) => event.preventDefault()}
      onClick={() => format(tag)}
    >
      <Icon size={16} />
    </button>
  ));
}

const alignmentIcons = {
  left: AlignLeft,
  center: AlignCenter,
  right: AlignRight,
};
const nextAlignment = {
  left: "center",
  center: "right",
  right: "left",
} as const;
type ListType = "bulleted-list" | "numbered-list";

export function CanvasToolbar({
  add,
  undo,
  redo,
  canUndo,
  canRedo,
  edit,
  block,
  format,
  showStyles,
  styleOpen,
  addOpen,
  align,
  toggleList,
  activeFormats,
}: {
  add: (anchor: HTMLButtonElement) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  edit: boolean;
  block?: Block;
  format: (tag: Format) => void;
  showStyles: (anchor: HTMLButtonElement) => void;
  styleOpen: boolean;
  addOpen: boolean;
  align: (value: NonNullable<Block["alignment"]>) => void;
  toggleList: (type: ListType) => void;
  activeFormats?: ReadonlySet<Format>;
}) {
  const canStyle = edit && !!block && isTextStyle(block.type);
  const canInline = canStyle && block.type !== "code";
  const blockStyle = blockLabel(block?.type ?? "text");
  const alignment = block?.alignment ?? "left";
  const Alignment = alignmentIcons[alignment];
  return (
    <div
      className={styles.formatRow}
      data-tour="canvas-toolbar"
      role="group"
      aria-label="Canvas controls"
    >
      <div
        className={styles.toolbar}
        onMouseDown={(event) => {
          if (event.target instanceof Element && event.target.closest("button"))
            event.preventDefault();
        }}
      >
        <div className={styles.toolbarGroup} role="group" aria-label="History">
          <button
            type="button"
            aria-label="Undo"
            title="Undo"
            onClick={undo}
            disabled={!canUndo || !edit}
          >
            <Undo2 size={16} />
          </button>
          <button
            type="button"
            aria-label="Redo"
            title="Redo"
            onClick={redo}
            disabled={!canRedo || !edit}
          >
            <Redo2 size={16} />
          </button>
        </div>
        <div
          className={styles.toolbarGroup}
          role="group"
          aria-label="Block style"
        >
          <button
            type="button"
            className={styles.stylePicker}
            aria-label="Block style"
            aria-haspopup="menu"
            aria-expanded={styleOpen}
            disabled={!edit || (!!block && !canStyle)}
            onClick={(event) => showStyles(event.currentTarget)}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                showStyles(event.currentTarget);
              }
            }}
          >
            <span>{blockStyle}</span>
            <ChevronDown size={15} strokeWidth={1.65} aria-hidden="true" />
          </button>
        </div>
        <div
          className={styles.toolbarGroup}
          role="group"
          aria-label="Inline formatting"
        >
          <InlineFormatButtons
            format={format}
            disabled={!canInline}
            activeFormats={activeFormats}
          />
        </div>
        <div
          className={styles.toolbarGroup}
          role="group"
          aria-label="Alignment, lists and size"
        >
          <button
            type="button"
            aria-label={`Alignment: ${alignment}. Align ${nextAlignment[alignment]}`}
            title={`Align ${nextAlignment[alignment]}`}
            onClick={() => align(nextAlignment[alignment])}
            disabled={!canStyle}
          >
            <Alignment size={16} />
          </button>
          <button
            type="button"
            aria-label="Bulleted list"
            title="Bulleted list"
            aria-pressed={block?.type === "bulleted-list"}
            onClick={() => toggleList("bulleted-list")}
            disabled={!canInline}
          >
            <List size={16} />
          </button>
          <button
            type="button"
            aria-label="Numbered list"
            title="Numbered list"
            aria-pressed={block?.type === "numbered-list"}
            onClick={() => toggleList("numbered-list")}
            disabled={!canInline}
          >
            <ListOrdered size={16} />
          </button>
          <button
            type="button"
            aria-label="Small text"
            title="Small text"
            onClick={() => format("small")}
            disabled={!canInline}
          >
            A−
          </button>
          <button
            type="button"
            aria-label="Large text"
            title="Large text"
            onClick={() => format("large")}
            disabled={!canInline}
          >
            A+
          </button>
        </div>
      </div>
      <button
        className={styles.toolbarAdd}
        data-picker-trigger="toolbar"
        type="button"
        onClick={(event) => add(event.currentTarget)}
        aria-haspopup="listbox"
        aria-expanded={addOpen}
        disabled={!edit}
      >
        <Plus size={16} /> Add a box
      </button>
    </div>
  );
}
