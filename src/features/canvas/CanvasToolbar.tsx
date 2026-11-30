import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Code2,
  Italic,
  Link2,
  ListTree,
  Plus,
  Redo2,
  Underline,
  Undo2,
} from "lucide-react";
import styles from "./canvas.module.css";

import type { Format } from "./selection-format";

export function CanvasToolbar({
  count,
  add,
  undo,
  redo,
  canUndo,
  canRedo,
  edit,
  format,
  align,
  dropCap,
  outline,
}: {
  count: number;
  add: () => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  edit: boolean;
  format: (tag: Format) => void;
  align: (value: "left" | "center" | "right") => void;
  dropCap: () => void;
  outline: () => void;
}) {
  return (
    <div className={styles.toolbar} role="group" aria-label="Canvas controls">
      <button type="button" onClick={add} disabled={!edit}>
        <Plus size={16} />
        Add a box
      </button>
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
      <button
        type="button"
        aria-label="Bold"
        title="Bold"
        onClick={() => format("strong")}
        disabled={!edit}
      >
        <Bold size={16} />
      </button>
      <button
        type="button"
        aria-label="Italic"
        title="Italic"
        onClick={() => format("em")}
        disabled={!edit}
      >
        <Italic size={16} />
      </button>
      <button
        type="button"
        aria-label="Underline"
        title="Underline"
        onClick={() => format("u")}
        disabled={!edit}
      >
        <Underline size={16} />
      </button>
      <button
        type="button"
        aria-label="Inline code"
        title="Inline code"
        onClick={() => format("code")}
        disabled={!edit}
      >
        <Code2 size={16} />
      </button>
      <button
        type="button"
        aria-label="Link"
        title="Link"
        onClick={() => format("a")}
        disabled={!edit}
      >
        <Link2 size={16} />
      </button>
      <button
        type="button"
        aria-label="Align left"
        title="Align left"
        onClick={() => align("left")}
        disabled={!edit}
      >
        <AlignLeft size={16} />
      </button>
      <button
        type="button"
        aria-label="Align center"
        title="Align center"
        onClick={() => align("center")}
        disabled={!edit}
      >
        <AlignCenter size={16} />
      </button>
      <button
        type="button"
        aria-label="Align right"
        title="Align right"
        onClick={() => align("right")}
        disabled={!edit}
      >
        <AlignRight size={16} />
      </button>
      <button type="button" onClick={dropCap} disabled={!edit}>
        Drop cap
      </button>
      <button
        type="button"
        title="Small text"
        aria-label="Small text"
        onClick={() => format("small")}
        disabled={!edit}
      >
        A−
      </button>
      <button
        type="button"
        title="Large text"
        aria-label="Large text"
        onClick={() => format("large")}
        disabled={!edit}
      >
        A+
      </button>
      <button type="button" onClick={outline}>
        <ListTree size={16} />
        Outline
      </button>
      <span className={styles.wordCount}>
        {count} {count === 1 ? "word" : "words"}
      </span>
    </div>
  );
}
