import {
  ArrowDown,
  ArrowUp,
  BetweenHorizontalStart,
  BetweenVerticalStart,
  Captions,
  ChevronRight,
  ClipboardPaste,
  Code2,
  Columns3,
  Eye,
  GripVertical,
  Image as ImageIcon,
  ImageUp,
  Link2,
  Minus,
  Pencil,
  Plus,
  Rows3,
  Trash2,
  Upload,
} from "lucide-react";
import Image from "next/image";
import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type CSSProperties,
  type DragEvent,
} from "react";
import { flushSync } from "react-dom";
import { playDeleteSound } from "@/shared/sound";
import { UploadOverlay } from "@/shared/ui/loading/LoadingPrimitives";
import { fetchWithRetryToast } from "@/shared/ui/loading/retry-action";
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
import {
  applyInlineShortcut,
  richTextAfterEdit,
  splitRichText,
} from "./selection-format";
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
  removeEmpty: () => boolean;
  insert: (blocks: Block[], replace?: boolean) => void;
  remove: () => void;
  move: (direction: number) => void;
  dragging?: boolean;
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

function TableCell({
  value,
  ariaLabel,
  readOnly,
  autoFocusField,
  widthKey,
  onChange,
}: {
  value: string;
  ariaLabel: string;
  readOnly: boolean;
  autoFocusField?: boolean;
  widthKey: string;
  onChange: (next: string) => void;
}) {
  const cellRef = useRef<HTMLTextAreaElement>(null);
  useTextareaHeight(cellRef, value, widthKey);
  return (
    <textarea
      ref={cellRef}
      rows={1}
      className={styles.tableCellField}
      aria-label={ariaLabel}
      data-block-field={autoFocusField ? true : undefined}
      readOnly={readOnly}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

function TableBlock({
  rows,
  readOnly,
  updateTable,
}: {
  rows: string[][];
  readOnly: boolean;
  updateTable: (rows: string[][]) => void;
}) {
  const colCount = rows[0]?.length || 1;
  const [colWidths, setColWidths] = useState<number[]>(() =>
    Array.from({ length: colCount }, () => 100 / colCount),
  );
  const tableRef = useRef<HTMLTableElement>(null);

  const widths =
    colWidths.length === colCount
      ? colWidths
      : Array.from({ length: colCount }, () => 100 / colCount);

  function startResize(index: number, startX: number) {
    const tableEl = tableRef.current;
    if (!tableEl) return;
    const tableWidth = tableEl.getBoundingClientRect().width;
    if (tableWidth <= 0) return;
    const startLeft = widths[index] ?? 100 / colCount;
    const startRight = widths[index + 1] ?? 100 / colCount;
    const combined = startLeft + startRight;
    const minShare = Math.min(12, combined / 2);

    function onMove(moveEvent: PointerEvent) {
      const deltaPct = ((moveEvent.clientX - startX) / tableWidth) * 100;
      const nextLeft = Math.max(
        minShare,
        Math.min(combined - minShare, startLeft + deltaPct),
      );
      const nextRight = combined - nextLeft;
      setColWidths(
        widths.map((w, i) =>
          i === index ? nextLeft : i === index + 1 ? nextRight : w,
        ),
      );
    }

    function onUp() {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  return (
    <div className={styles.table} tabIndex={0} role="region" aria-label="Table">
      <table
        ref={tableRef}
        className={styles.tableGrid}
        style={{ "--table-cols": colCount } as CSSProperties}
      >
        <colgroup>
          {widths.map((w, index) => (
            <col key={index} style={{ width: `${w}%` }} />
          ))}
        </colgroup>
        <thead>
          <tr>
            {rows[0].map((value, index) => (
              <th key={index}>
                <TableCell
                  value={value}
                  ariaLabel={"Row 1, column " + (index + 1)}
                  readOnly={readOnly}
                  autoFocusField={index === 0}
                  widthKey={`${colCount}:${Math.round(widths[index] * 10)}`}
                  onChange={(next) =>
                    updateTable(
                      rows.map((row, r) =>
                        row.map((cell, c) =>
                          r === 0 && c === index ? next : cell,
                        ),
                      ),
                    )
                  }
                />
                {!readOnly && index < colCount - 1 && (
                  <button
                    type="button"
                    className={styles.colResizer}
                    aria-label={`Resize column ${index + 1}`}
                    title="Drag to resize column (double-click to reset)"
                    onPointerDown={(event) => {
                      event.preventDefault();
                      startResize(index, event.clientX);
                    }}
                    onDoubleClick={() =>
                      setColWidths(
                        Array.from({ length: colCount }, () => 100 / colCount),
                      )
                    }
                  />
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.slice(1).map((row, r) => (
            <tr key={r}>
              {row.map((value, c) => (
                <td key={c}>
                  <TableCell
                    value={value}
                    ariaLabel={`Row ${r + 2}, column ${c + 1}`}
                    readOnly={readOnly}
                    widthKey={`${colCount}:${Math.round((widths[c] ?? 100 / colCount) * 10)}`}
                    onChange={(next) =>
                      updateTable(
                        rows.map((line, i) =>
                          line.map((cell, j) =>
                            i === r + 1 && j === c ? next : cell,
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
        <div className={`${styles.inlineActions} ${styles.tableIconActions}`}>
          <button
            type="button"
            aria-label="Add row"
            title="Add row"
            data-tooltip="Add row"
            disabled={rows.length >= 50}
            onClick={() => updateTable([...rows, rows[0].map(() => "")])}
          >
            <BetweenHorizontalStart size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={styles.dangerAction}
            aria-label="Remove row"
            title="Remove row"
            data-tooltip="Remove row"
            disabled={rows.length <= 1}
            onClick={() => {
              updateTable(rows.slice(0, -1));
              playDeleteSound();
            }}
          >
            <Rows3 size={14} aria-hidden="true" />
            <Minus size={11} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Add column"
            title="Add column"
            data-tooltip="Add column"
            disabled={rows[0].length >= 20}
            onClick={() => updateTable(rows.map((row) => [...row, ""]))}
          >
            <BetweenVerticalStart size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={styles.dangerAction}
            aria-label="Remove column"
            title="Remove column"
            data-tooltip="Remove column"
            disabled={rows[0].length <= 1}
            onClick={() => {
              updateTable(rows.map((row) => row.slice(0, -1)));
              playDeleteSound();
            }}
          >
            <Columns3 size={14} aria-hidden="true" />
            <Minus size={11} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}

const pastedImageAssets = new Set<string>();

export async function uploadImage(
  file: File,
  signal?: AbortSignal,
): Promise<string> {
  const body = new FormData();
  body.set("file", file);
  const response = await fetchWithRetryToast(
    "/api/me/assets",
    {
      method: "POST",
      body,
      ...(signal && { signal }),
    },
    { timeoutMs: 25_000 },
  );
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
  removeEmpty,
  insert,
  remove,
  move,
  dragging = false,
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
  const [altOpen, setAltOpen] = useState(() => {
    if (
      block.type === "image" &&
      block.assetId &&
      pastedImageAssets.has(block.assetId)
    ) {
      pastedImageAssets.delete(block.assetId);
      return true;
    }
    return false;
  });
  const [htmlTab, setHtmlTab] = useState<"preview" | "code">(() =>
    (block.html ?? "").trim() ? "preview" : "code",
  );
  const [editingUrl, setEditingUrl] = useState(() => !(block.url ?? "").trim());
  const blockRef = useRef<HTMLDivElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const grip = useRef<HTMLButtonElement>(null);
  const richPreview = useRef<HTMLDivElement>(null);
  const richMirror = useRef<HTMLDivElement>(null);
  const outstandingUpload = useRef(false);
  const hasRich = Boolean(block.richText && block.type !== "code");
  useTextareaHeight(
    textarea,
    block.text ?? "",
    hasRich && !editing ? "preview" : block.type,
  );
  useEffect(() => {
    if (!hasRich) {
      if (richPreview.current) richPreview.current.innerHTML = "";
      if (richMirror.current) richMirror.current.innerHTML = "";
      if (textarea.current) textarea.current.style.minHeight = "";
      return;
    }
    const html = sanitizedRichText(block.richText ?? "");
    const probe = document.createElement("div");
    probe.innerHTML = html;
    for (const br of probe.querySelectorAll("br")) br.replaceWith("\n");
    if (probe.textContent !== (block.text ?? "")) {
      if (richPreview.current) richPreview.current.innerHTML = "";
      if (richMirror.current) richMirror.current.innerHTML = "";
      change({ richText: undefined });
      return;
    }
    if (richPreview.current) richPreview.current.innerHTML = html;
    if (richMirror.current) {
      richMirror.current.innerHTML = html;
      if (textarea.current) {
        textarea.current.style.minHeight =
          richMirror.current.scrollHeight + "px";
      }
    }
  }, [hasRich, block.richText, block.text, editing, change]);

  async function setImage(file: File, openAlt = false) {
    if (outstandingUpload.current) return;
    outstandingUpload.current = true;
    setUploading(true);
    setUploadError(false);
    try {
      change({ assetId: await uploadImage(file) });
      if (openAlt && !block.alt?.trim() && !block.decorative) setAltOpen(true);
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
      notice(
        files.length > 1
          ? `Uploading ${files.length} pasted images…`
          : "Uploading pasted image…",
        "info",
      );
      void Promise.allSettled(files.map((file) => uploadImage(file))).then(
        (results) => {
          const images = results.flatMap((result) => {
            if (result.status !== "fulfilled") return [];
            pastedImageAssets.add(result.value);
            return [{ ...newBlock("image"), assetId: result.value }];
          });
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
      ref={blockRef}
      id={"block-" + block.id}
      className={styles.block}
      data-kind={block.type}
      data-active={active}
      data-dragging={dragging || undefined}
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
              if (
                blockRef.current &&
                typeof event.dataTransfer.setDragImage === "function"
              ) {
                event.dataTransfer.setDragImage(blockRef.current, 24, 16);
              }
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
                className={styles.dangerAction}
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
        <TableBlock rows={rows} readOnly={readOnly} updateTable={updateTable} />
      ) : block.type === "image" ? (
        <div
          className={styles.fields}
          onPaste={(event) => {
            if (readOnly) return;
            const files = Array.from(event.clipboardData.files).filter((f) =>
              f.type.startsWith("image/"),
            );
            if (!files.length) return;
            event.preventDefault();
            void setImage(files[0], true);
          }}
        >
          {!readOnly && (
            <input
              ref={imageInputRef}
              className={styles.srOnlyInput}
              aria-label="Image file"
              type="file"
              accept="image/png,image/jpeg,image/gif,image/svg+xml"
              disabled={uploading}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void setImage(file);
                event.target.value = "";
              }}
            />
          )}
          {block.assetId ? (
            <div className={styles.imageFrame}>
              {uploading && <UploadOverlay label="Replacing image…" />}
              <Image
                unoptimized
                width={600}
                height={300}
                src={"/api/me/assets/" + block.assetId + "/content"}
                alt={block.decorative ? "" : (block.alt ?? "")}
              />
              {!readOnly && (
                <div
                  className={styles.imageToolbar}
                  role="toolbar"
                  aria-label="Image options"
                >
                  <button
                    type="button"
                    aria-label="Replace image"
                    title="Replace image"
                    disabled={uploading}
                    onClick={() => imageInputRef.current?.click()}
                  >
                    <ImageUp size={15} />
                  </button>
                  <button
                    type="button"
                    aria-label="Edit alt text"
                    title="Edit alt text"
                    aria-expanded={altOpen}
                    onClick={() => setAltOpen((current) => !current)}
                  >
                    <Captions size={15} />
                  </button>
                  <button
                    type="button"
                    className={styles.dangerAction}
                    aria-label="Remove image"
                    title="Remove image"
                    onClick={() => {
                      setAltOpen(false);
                      change({ assetId: undefined });
                      playDeleteSound();
                    }}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              )}
              {!readOnly && altOpen && (
                <div className={styles.imageAltPanel}>
                  <label>
                    Alternative text{" "}
                    <input
                      disabled={block.decorative}
                      required={!block.decorative}
                      placeholder="Describe this image for readers"
                      value={block.alt ?? ""}
                      onChange={(event) => change({ alt: event.target.value })}
                    />
                  </label>
                  <label className={styles.checkboxInline}>
                    <input
                      type="checkbox"
                      checked={block.decorative ?? false}
                      onChange={(event) =>
                        change({ decorative: event.target.checked })
                      }
                    />{" "}
                    Mark as decorative
                  </label>
                </div>
              )}
            </div>
          ) : (
            !readOnly && (
              <div
                className={styles.imageDropzone}
                tabIndex={0}
                data-block-field
                aria-label="Upload or paste an image"
              >
                <ImageIcon
                  size={34}
                  strokeWidth={1.5}
                  className={styles.imageDropIcon}
                  aria-hidden="true"
                />
                <p className={styles.imageDropTitle}>
                  {uploading
                    ? "Uploading image…"
                    : "Upload or paste your image"}
                </p>
                <p className={styles.imageDropHint}>
                  Choose a file, paste from clipboard, or drop an image
                </p>
                <div className={styles.imageDropActions}>
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => imageInputRef.current?.click()}
                  >
                    <Upload size={14} aria-hidden="true" /> Choose image
                  </button>
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={async () => {
                      if (
                        typeof navigator === "undefined" ||
                        !navigator.clipboard?.read
                      ) {
                        notice("Press Ctrl/Cmd+V to paste an image.", "info");
                        return;
                      }
                      try {
                        const items = await navigator.clipboard.read();
                        for (const item of items) {
                          const imageType = item.types.find((t) =>
                            t.startsWith("image/"),
                          );
                          if (imageType) {
                            const blob = await item.getType(imageType);
                            const ext = imageType.split("/")[1] || "png";
                            const file = new File(
                              [blob],
                              `pasted-image.${ext}`,
                              { type: imageType },
                            );
                            await setImage(file);
                            return;
                          }
                        }
                        notice("No image found on your clipboard.", "warning");
                      } catch {
                        notice("Press Ctrl/Cmd+V to paste an image.", "info");
                      }
                    }}
                  >
                    <ClipboardPaste size={14} aria-hidden="true" /> Paste image
                  </button>
                </div>
              </div>
            )
          )}
          {!readOnly && uploadError && (
            <p role="alert">
              We couldn’t upload this image. Try a supported image up to 8 MB.
            </p>
          )}
        </div>
      ) : block.type === "url-embed" ? (
        <div className={styles.embedCard}>
          <div className={styles.embedHeader}>
            <span className={styles.embedBadge}>
              <Link2 size={14} aria-hidden="true" /> Embed
            </span>
            {!readOnly && block.url && safeHttpUrl(block.url) && (
              <button
                type="button"
                className={styles.embedAction}
                onClick={() => setEditingUrl((current) => !current)}
              >
                {editingUrl ? (
                  <>
                    <Eye size={14} aria-hidden="true" /> Done
                  </>
                ) : (
                  <>
                    <Pencil size={14} aria-hidden="true" /> Edit URL
                  </>
                )}
              </button>
            )}
          </div>
          {!readOnly &&
            (editingUrl || !block.url || !safeHttpUrl(block.url)) && (
              <div className={styles.embedUrlRow}>
                <label>
                  Website URL
                  <input
                    data-block-field
                    type="url"
                    placeholder="https://example.com"
                    value={block.url ?? ""}
                    onChange={(event) => change({ url: event.target.value })}
                  />
                </label>
              </div>
            )}
          {block.url ? (
            safeHttpUrl(block.url) ? (
              <SafeEmbed url={block.url} />
            ) : (
              <p role="status" className={styles.embedEmpty}>
                Enter an HTTP or HTTPS URL without credentials.
              </p>
            )
          ) : (
            <p className={styles.embedEmpty}>
              Paste a link above to embed it in your article.
            </p>
          )}
        </div>
      ) : block.type === "html-embed" ? (
        <div className={styles.embedCard}>
          <div className={styles.embedHeader}>
            <span className={styles.embedBadge}>
              <Code2 size={14} aria-hidden="true" /> HTML
            </span>
            {!readOnly && (
              <div
                className={styles.segmentedTabs}
                role="tablist"
                aria-label="HTML view"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={htmlTab === "preview"}
                  onClick={() => setHtmlTab("preview")}
                >
                  <Eye size={14} aria-hidden="true" /> Preview
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={htmlTab === "code"}
                  onClick={() => setHtmlTab("code")}
                >
                  <Code2 size={14} aria-hidden="true" /> Code
                </button>
              </div>
            )}
          </div>
          {!readOnly && htmlTab === "code" ? (
            <div role="tabpanel" className={styles.embedCodePanel}>
              <label>
                HTML source
                <textarea
                  data-block-field
                  className={styles.embedCodeField}
                  placeholder="<div>Your HTML here…</div>"
                  value={block.html ?? ""}
                  onChange={(event) => change({ html: event.target.value })}
                  rows={6}
                />
              </label>
              <div className={styles.embedSettings}>
                <label>
                  Frame height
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
                <label className={styles.checkboxInline}>
                  <input
                    type="checkbox"
                    checked={block.scripts ?? false}
                    onChange={(event) =>
                      change({ scripts: event.target.checked })
                    }
                  />{" "}
                  Allow inline scripts
                </label>
              </div>
            </div>
          ) : (
            <div role="tabpanel" className={styles.embedPreviewPanel}>
              {(block.html ?? "").trim() ? (
                <SafeEmbed
                  html={block.html}
                  scripts={block.scripts}
                  height={block.height}
                />
              ) : (
                <p className={styles.embedEmpty}>
                  No HTML yet — switch to Code to write markup.
                </p>
              )}
            </div>
          )}
        </div>
      ) : (
        <>
          {hasRich && !editing ? (
            <div
              key="rich-preview"
              data-block-field
              ref={richPreview}
              className={styles.richPreview}
              style={{ textAlign: block.alignment }}
              tabIndex={readOnly ? undefined : 0}
              onFocus={() => {
                if (!readOnly) {
                  flushSync(() => setEditing(true));
                  textarea.current?.focus();
                }
              }}
            />
          ) : (
            <div key="prose-stack" className={styles.proseStack}>
              {hasRich && (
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
                data-rich={hasRich ? "true" : undefined}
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
                    const caret =
                      event.currentTarget.selectionStart ?? text.length;
                    const updatedMarkup = richTextAfterEdit(
                      block.text ?? "",
                      block.richText,
                      text,
                    );
                    const inlineMatch =
                      block.type !== "code" &&
                      !input.isComposing &&
                      (!input.inputType || input.inputType === "insertText") &&
                      applyInlineShortcut(text, updatedMarkup, caret);
                    if (inlineMatch) {
                      const field = event.currentTarget;
                      change(
                        {
                          text: inlineMatch.text,
                          richText: inlineMatch.richText,
                        },
                        true,
                      );
                      requestAnimationFrame(() => {
                        field.setSelectionRange(
                          inlineMatch.caret,
                          inlineMatch.caret,
                        );
                        rememberSelection(field);
                      });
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
                  const listItem =
                    block.type === "numbered-list" ||
                    block.type === "bulleted-list";
                  if (
                    listItem &&
                    ((event.key === "Enter" && !event.shiftKey && !value) ||
                      (event.key === "Backspace" &&
                        selectionStart === 0 &&
                        selectionEnd === 0) ||
                      (event.key === "Delete" && !value))
                  ) {
                    // Leaving a list: the item becomes a plain text block, and
                    // the next key press follows the text block's rules.
                    event.preventDefault();
                    change({ type: "text" });
                  } else if (
                    event.key === "Enter" &&
                    !event.shiftKey &&
                    block.type !== "code"
                  ) {
                    event.preventDefault();
                    split(value, selectionStart, selectionEnd);
                  } else if (
                    (event.key === "Backspace" || event.key === "Delete") &&
                    !value &&
                    removeEmpty()
                  ) {
                    event.preventDefault();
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
