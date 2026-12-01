import {
  ArrowDown,
  ArrowUp,
  ChevronRight,
  GripVertical,
  Plus,
  Trash2,
} from "lucide-react";
import Image from "next/image";
import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
} from "react";
import { playDeleteSound } from "@/shared/sound";
import {
  blockLabel,
  newBlock,
  type Block,
  type BlockType,
} from "./blocks/block-registry";
import {
  clipboardBlocks,
  escapeText,
  pastePosition,
  sanitizedRichText,
} from "./clipboard";
import { SafeEmbed, safeHttpUrl } from "@/shared/ui/SafeEmbed";
import { useTextareaHeight } from "./use-textarea-height";
import { richTextAfterEdit, splitRichText } from "./selection-format";
import styles from "./canvas.module.css";

export type DropSide = "before" | "after";
const blockDragType = "application/x-zukx-block";

function sideOf(event: DragEvent<HTMLDivElement>): DropSide {
  const rect = event.currentTarget.getBoundingClientRect();
  return event.clientY < rect.top + rect.height / 2 ? "before" : "after";
}

type Props = {
  block: Block;
  readOnly: boolean;
  active: boolean;
  first: boolean;
  last: boolean;
  change: (update: Partial<Block>, typing?: boolean) => void;
  openPicker: (
    anchor: HTMLElement,
    mode: "insert" | "replace" | "change",
  ) => void;
  split: (text: string, start: number, end: number) => void;
  join: () => boolean;
  insert: (blocks: Block[], replace?: boolean) => void;
  remove: () => void;
  move: (direction: number) => void;
  dropSide?: DropSide;
  startDrag: () => void;
  markDrop: (side: DropSide) => void;
  clearDrop: (all?: boolean) => void;
  drop: (source: string, side: DropSide) => void;
  select: () => void;
  rememberSelection: (field: HTMLTextAreaElement) => void;
  notice: (
    message: string,
    intent?: "info" | "warning" | "error" | "success",
  ) => void;
};

const typingShortcuts = new Map<string, BlockType>([
  ["#", "heading"],
  ["##", "subheading"],
  ["-", "bulleted-list"],
  ["*", "bulleted-list"],
  ["1.", "numbered-list"],
  [">", "block-quote"],
]);

export async function uploadImage(
  file: File,
  signal?: AbortSignal,
): Promise<string> {
  const body = new FormData();
  body.set("file", file);
  const response = await fetch("/api/me/assets", {
    method: "POST",
    body,
    ...(signal && { signal }),
  });
  if (!response.ok) {
    let message = "Upload failed";
    try {
      const payload = (await response.json()) as { message?: string };
      if (typeof payload?.message === "string" && payload.message.trim()) {
        message = payload.message;
      }
    } catch {
      // Ignore non-JSON error responses.
    }
    throw new Error(message);
  }
  const { id } = await response.json();
  if (typeof id !== "string" || !/^[a-f0-9-]{36}$/.test(id))
    throw new Error("Missing asset ID");
  return id;
}

export function BlockEditor({
  block,
  readOnly,
  active,
  first,
  last,
  change,
  openPicker,
  split,
  join,
  insert,
  remove,
  move,
  dropSide,
  startDrag,
  markDrop,
  clearDrop,
  drop,
  select,
  rememberSelection,
  notice,
}: Props) {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState(false);
  const [editing, setEditing] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const grip = useRef<HTMLButtonElement>(null);
  const richPreview = useRef<HTMLDivElement>(null);
  const richMirror = useRef<HTMLDivElement>(null);
  const outstandingUpload = useRef(false);
  useTextareaHeight(
    textarea,
    block.text ?? "",
    block.richText && !editing ? "preview" : block.type,
  );
  useEffect(() => {
    const html = sanitizedRichText(block.richText ?? "");
    if (richPreview.current) richPreview.current.innerHTML = html;
    if (richMirror.current) richMirror.current.innerHTML = html;
  }, [block.richText, editing]);

  async function setImage(file: File) {
    if (outstandingUpload.current) return;
    outstandingUpload.current = true;
    setUploading(true);
    setUploadError(false);
    try {
      change({ assetId: await uploadImage(file) });
    } catch (failure) {
      setUploadError(true);
      const message =
        failure instanceof Error &&
        failure.message &&
        failure.message !== "Upload failed"
          ? failure.message
          : "We couldn’t upload this image. Try a supported image up to 8 MB.";
      notice(message, "error");
    } finally {
      outstandingUpload.current = false;
      setUploading(false);
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const field = event.currentTarget;
    const files = Array.from(event.clipboardData.files).filter((file) =>
      file.type.startsWith("image/"),
    );
    const content = clipboardBlocks(
      event.clipboardData.getData("text/html"),
      event.clipboardData.getData("text/plain"),
    );
    if (!content.blocks.length && !files.length) return;
    event.preventDefault();
    const mode = pastePosition(
      field.value,
      field.selectionStart,
      content.blocks,
    );
    if (mode === "inline") {
      const [pasted] = content.blocks;
      const { value, selectionStart, selectionEnd } = field;
      const prefix = value.slice(0, selectionStart);
      const suffix = value.slice(selectionEnd);
      const inserted = pasted.text ?? "";
      const text = prefix + inserted + suffix;
      const [before, after] = splitRichText(
        value,
        block.richText,
        selectionStart,
        selectionEnd,
      );
      const markup =
        (before ?? escapeText(prefix)) +
        (pasted.richText ?? escapeText(inserted)) +
        (after ?? escapeText(suffix));
      change({
        text,
        richText: markup === escapeText(text) ? undefined : markup,
      });
    } else if (content.blocks.length) {
      insert(content.blocks, mode === "replace");
    }
    if (content.omitted && !files.length)
      notice("Some pasted content could not be added.", "warning");
    if (files.length) {
      void Promise.allSettled(files.map((file) => uploadImage(file))).then(
        (results) => {
          const images = results.flatMap((result) =>
            result.status === "fulfilled"
              ? [{ ...newBlock("image"), assetId: result.value }]
              : [],
          );
          if (images.length) insert(images);
          if (images.length < files.length)
            notice("Some pasted images could not be uploaded.", "error");
        },
      );
    }
  }

  function updateTable(rows: string[][]) {
    change({ rows });
  }

  const rows = block.rows ?? [[""]];
  const label = blockLabel(block.type);

  return (
    <div
      id={"block-" + block.id}
      className={styles.block}
      data-kind={block.type}
      data-active={active}
      data-drop-side={dropSide}
      tabIndex={-1}
      onFocus={select}
      onDragOver={(event) => {
        if (readOnly) return;
        if (event.dataTransfer.types.includes(blockDragType)) {
          event.preventDefault();
          event.dataTransfer.dropEffect = "move";
          markDrop(sideOf(event));
        } else if (
          block.type === "image" &&
          event.dataTransfer.types.includes("Files")
        ) {
          event.preventDefault();
        }
      }}
      onDragLeave={(event) => {
        if (
          !(event.relatedTarget instanceof Node) ||
          !event.currentTarget.contains(event.relatedTarget)
        )
          clearDrop();
      }}
      onDrop={(event) => {
        clearDrop(true);
        if (readOnly) return;
        const source = event.dataTransfer.getData(blockDragType);
        const file = event.dataTransfer.files[0];
        if (source) {
          event.preventDefault();
          drop(source, dropSide ?? sideOf(event));
        } else if (file && block.type === "image") {
          event.preventDefault();
          void setImage(file);
        }
      }}
    >
      {!readOnly && (
        <div
          className={styles.blockActions}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget))
              setActionsOpen(false);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape" && actionsOpen) {
              event.stopPropagation();
              setActionsOpen(false);
              grip.current?.focus();
            }
          }}
        >
          <button
            type="button"
            aria-label="Insert box below"
            title="Insert box below"
            aria-haspopup="listbox"
            onClick={(event) => {
              setActionsOpen(false);
              openPicker(event.currentTarget, "insert");
            }}
          >
            <Plus size={14} />
          </button>
          <button
            type="button"
            ref={grip}
            draggable
            className={styles.grip}
            aria-label="Block actions"
            title="Block actions"
            aria-expanded={actionsOpen}
            onClick={(event) => {
              event.currentTarget.focus();
              setActionsOpen(!actionsOpen);
            }}
            onDragStart={(event) => {
              setActionsOpen(false);
              startDrag();
              event.dataTransfer.setData(blockDragType, block.id);
              event.dataTransfer.effectAllowed = "move";
            }}
            onDragEnd={() => clearDrop(true)}
          >
            <GripVertical size={15} />
          </button>
          {actionsOpen && (
            <div
              className={styles.blockActionPanel}
              role="group"
              aria-label="Block actions"
            >
              <button
                type="button"
                aria-label={"Change " + label + " type"}
                aria-haspopup="menu"
                onClick={() => {
                  const anchor = grip.current;
                  if (!anchor) return;
                  setActionsOpen(false);
                  openPicker(anchor, "change");
                }}
              >
                {label} <ChevronRight size={14} aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Move up"
                title="Move up"
                disabled={first}
                onClick={() => {
                  grip.current?.focus();
                  setActionsOpen(false);
                  move(-1);
                }}
              >
                <ArrowUp size={14} />
              </button>
              <button
                type="button"
                aria-label="Move down"
                title="Move down"
                disabled={last}
                onClick={() => {
                  grip.current?.focus();
                  setActionsOpen(false);
                  move(1);
                }}
              >
                <ArrowDown size={14} />
              </button>
              <button
                type="button"
                aria-label="Delete block"
                title="Delete block"
                onClick={remove}
              >
                <Trash2 size={14} />
              </button>
            </div>
          )}
        </div>
      )}
      {block.type === "divider" ? (
        <hr />
      ) : block.type === "table" ? (
        <div className={styles.table}>
          <table>
            <thead>
              <tr>
                {rows[0].map((value, index) => (
                  <th key={index}>
                    <input
                      aria-label={"Row 1, column " + (index + 1)}
                      data-block-field
                      readOnly={readOnly}
                      value={value}
                      onChange={(event) =>
                        updateTable(
                          rows.map((row, r) =>
                            row.map((cell, c) =>
                              r === 0 && c === index
                                ? event.target.value
                                : cell,
                            ),
                          ),
                        )
                      }
                    />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(1).map((row, r) => (
                <tr key={r}>
                  {row.map((value, c) => (
                    <td key={c}>
                      <input
                        aria-label={`Row ${r + 2}, column ${c + 1}`}
                        readOnly={readOnly}
                        value={value}
                        onChange={(event) =>
                          updateTable(
                            rows.map((line, i) =>
                              line.map((cell, j) =>
                                i === r + 1 && j === c
                                  ? event.target.value
                                  : cell,
                              ),
                            ),
                          )
                        }
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {!readOnly && (
            <div className={styles.inlineActions}>
              <button
                type="button"
                disabled={rows.length >= 50}
                onClick={() => updateTable([...rows, rows[0].map(() => "")])}
              >
                Add row
              </button>
              <button
                type="button"
                disabled={rows.length <= 1}
                onClick={() => {
                  updateTable(rows.slice(0, -1));
                  playDeleteSound();
                }}
              >
                Remove row
              </button>
              <button
                type="button"
                disabled={rows[0].length >= 20}
                onClick={() => updateTable(rows.map((row) => [...row, ""]))}
              >
                Add column
              </button>
              <button
                type="button"
                disabled={rows[0].length <= 1}
                onClick={() => {
                  updateTable(rows.map((row) => row.slice(0, -1)));
                  playDeleteSound();
                }}
              >
                Remove column
              </button>
            </div>
          )}
        </div>
      ) : block.type === "image" ? (
        <div className={styles.fields}>
          {block.assetId && (
            <Image
              unoptimized
              width={600}
              height={300}
              src={"/api/me/assets/" + block.assetId + "/content"}
              alt={block.decorative ? "" : (block.alt ?? "")}
            />
          )}
          {!readOnly && (
            <>
              <label>
                {block.assetId ? "Replace image" : "Upload or drop an image"}
                <input
                  data-block-field
                  type="file"
                  accept="image/png,image/jpeg,image/gif,image/svg+xml"
                  disabled={uploading}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void setImage(file);
                    event.target.value = "";
                  }}
                />
              </label>
              <label>
                Alternative text{" "}
                <input
                  disabled={block.decorative}
                  required={!block.decorative}
                  value={block.alt ?? ""}
                  onChange={(event) => change({ alt: event.target.value })}
                />
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={block.decorative ?? false}
                  onChange={(event) =>
                    change({ decorative: event.target.checked })
                  }
                />{" "}
                Mark as decorative
              </label>
              {uploadError && (
                <p role="alert">
                  We couldn’t upload this image. Try a supported image up to 8
                  MB.
                </p>
              )}
            </>
          )}
        </div>
      ) : block.type === "url-embed" ? (
        <div className={styles.fields}>
          {!readOnly && (
            <label>
              Website URL
              <input
                data-block-field
                type="url"
                value={block.url ?? ""}
                onChange={(event) => change({ url: event.target.value })}
              />
            </label>
          )}
          {block.url &&
            (safeHttpUrl(block.url) ? (
              <SafeEmbed url={block.url} />
            ) : (
              <p role="status">
                Enter an HTTP or HTTPS URL without credentials.
              </p>
            ))}
        </div>
      ) : block.type === "html-embed" ? (
        <div className={styles.fields}>
          {!readOnly && (
            <>
              <label>
                HTML source
                <textarea
                  data-block-field
                  value={block.html ?? ""}
                  onChange={(event) => change({ html: event.target.value })}
                  rows={4}
                />
              </label>
              <label>
                Frame height{" "}
                <input
                  type="number"
                  min={80}
                  max={1200}
                  value={block.height ?? 250}
                  onChange={(event) =>
                    change({ height: event.target.valueAsNumber || 250 })
                  }
                />
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={block.scripts ?? false}
                  onChange={(event) =>
                    change({ scripts: event.target.checked })
                  }
                />{" "}
                Allow inline scripts
              </label>
            </>
          )}
          <SafeEmbed
            html={block.html}
            scripts={block.scripts}
            height={block.height}
          />
        </div>
      ) : (
        <>
          {block.richText && !editing ? (
            <div
              data-block-field
              ref={richPreview}
              className={styles.richPreview}
              style={{ textAlign: block.alignment }}
              tabIndex={readOnly ? undefined : 0}
              onFocus={() => {
                if (!readOnly) {
                  setEditing(true);
                  requestAnimationFrame(() =>
                    textarea.current?.focus({ preventScroll: true }),
                  );
                }
              }}
            />
          ) : (
            <div className={styles.proseStack}>
              {block.richText && block.type !== "code" && (
                <div
                  ref={richMirror}
                  aria-hidden="true"
                  className={`${styles.richPreview} ${styles.richMirror}`}
                  data-drop-cap={block.dropCap}
                  style={{ textAlign: block.alignment }}
                />
              )}
              <textarea
                data-block-field
                data-prose-field
                data-rich={
                  block.richText && block.type !== "code" ? "true" : undefined
                }
                className={styles.proseField}
                ref={textarea}
                aria-label={label}
                data-drop-cap={block.dropCap}
                style={{ textAlign: block.alignment }}
                value={block.text ?? ""}
                readOnly={readOnly}
                placeholder={
                  block.type === "text"
                    ? "Write something, or type / for blocks…"
                    : label
                }
                rows={1}
                onFocus={() => setEditing(true)}
                onSelect={(event) => rememberSelection(event.currentTarget)}
                onBlur={(event) => {
                  rememberSelection(event.currentTarget);
                  setEditing(false);
                }}
                onChange={(event) => {
                  const text = event.currentTarget.value;
                  if (block.type === "text" && !block.text && text === "/") {
                    openPicker(event.currentTarget, "replace");
                    return;
                  }
                  const input = event.nativeEvent as InputEvent;
                  const shortcut =
                    block.type === "text" &&
                    block.text &&
                    !block.richText &&
                    !input.isComposing &&
                    (!input.inputType || input.inputType === "insertText") &&
                    text === block.text + " " &&
                    typingShortcuts.get(block.text);
                  if (shortcut) {
                    insert(
                      [
                        {
                          ...newBlock(shortcut, block.id),
                          alignment: block.alignment,
                        },
                      ],
                      true,
                    );
                  } else {
                    change(
                      {
                        text,
                        richText: richTextAfterEdit(
                          block.text ?? "",
                          block.richText,
                          text,
                        ),
                      },
                      true,
                    );
                  }
                }}
                onPaste={readOnly ? undefined : handlePaste}
                onKeyDown={(event) => {
                  if (
                    readOnly ||
                    event.nativeEvent.isComposing ||
                    event.ctrlKey ||
                    event.metaKey
                  )
                    return;
                  if (
                    event.altKey &&
                    (event.key === "ArrowUp" || event.key === "ArrowDown")
                  ) {
                    event.preventDefault();
                    move(event.key === "ArrowUp" ? -1 : 1);
                    return;
                  }
                  if (event.altKey) return;

                  const { value, selectionStart, selectionEnd } =
                    event.currentTarget;
                  if (
                    event.key === "Enter" &&
                    !event.shiftKey &&
                    block.type !== "code"
                  ) {
                    event.preventDefault();
                    split(value, selectionStart, selectionEnd);
                  } else if (
                    event.key === "Backspace" &&
                    selectionStart === 0 &&
                    selectionEnd === 0 &&
                    join()
                  ) {
                    event.preventDefault();
                  }
                }}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}
