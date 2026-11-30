import { ArrowDown, ArrowUp, GripVertical, Plus, Trash2 } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState, type ClipboardEvent } from "react";
import {
  blockLabel,
  blockTypes,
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
import styles from "./canvas.module.css";

type Props = {
  block: Block;
  readOnly: boolean;
  first: boolean;
  last: boolean;
  change: (update: Partial<Block>) => void;
  changeType: (type: BlockType) => void;
  insert: (blocks: Block[], replace?: boolean) => void;
  remove: () => void;
  move: (direction: number) => void;
  drop: (source: string) => void;
  select: () => void;
  notice: (message: string) => void;
};

export async function uploadImage(file: File): Promise<string> {
  const body = new FormData();
  body.set("file", file);
  const response = await fetch("/api/me/assets", { method: "POST", body });
  if (!response.ok) throw new Error("Upload failed");
  const { id } = await response.json();
  if (typeof id !== "string" || !/^[a-f0-9-]{36}$/.test(id))
    throw new Error("Missing asset ID");
  return id;
}

export function BlockEditor({
  block,
  readOnly,
  first,
  last,
  change,
  changeType,
  insert,
  remove,
  move,
  drop,
  select,
  notice,
}: Props) {
  const [query, setQuery] = useState<string | null>(null);
  const [selected, setSelected] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState(false);
  const [editing, setEditing] = useState(false);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const richPreview = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const outstandingUpload = useRef(false);
  const filtered = blockTypes.filter(([, name]) =>
    name.toLowerCase().includes(query?.toLowerCase() ?? ""),
  );

  useEffect(() => {
    if (query === "") search.current?.focus();
  }, [query]);

  useEffect(() => {
    if (richPreview.current)
      richPreview.current.innerHTML = sanitizedRichText(block.richText ?? "");
  }, [block.richText, editing]);

  function choose(type: BlockType) {
    setQuery(null);
    changeType(type);
    requestAnimationFrame(() => {
      const root = document.getElementById("block-" + block.id);
      root?.querySelector<HTMLElement>("[data-block-field]")?.focus();
    });
  }

  async function setImage(file: File) {
    if (outstandingUpload.current) return;
    outstandingUpload.current = true;
    setUploading(true);
    setUploadError(false);
    try {
      change({ assetId: await uploadImage(file) });
    } catch {
      setUploadError(true);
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
      const prefix = field.value.slice(0, field.selectionStart);
      const suffix = field.value.slice(field.selectionEnd);
      const text = prefix + (pasted.text ?? "") + suffix;
      const richText = pasted.richText
        ? escapeText(prefix) + pasted.richText + escapeText(suffix)
        : undefined;
      change({ text, richText });
    } else if (content.blocks.length) {
      insert(content.blocks, mode === "replace");
    }
    if (content.omitted && !files.length)
      notice("Some pasted content could not be added.");
    if (files.length) {
      void Promise.allSettled(files.map(uploadImage)).then((results) => {
        const images = results.flatMap((result) =>
          result.status === "fulfilled"
            ? [{ ...newBlock("image"), assetId: result.value }]
            : [],
        );
        if (images.length) insert(images);
        if (images.length < files.length)
          notice("Some pasted images could not be uploaded.");
      });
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
      onFocus={select}
      onDragOver={(event) => {
        if (!readOnly) event.preventDefault();
      }}
      onDrop={(event) => {
        if (readOnly) return;
        const source = event.dataTransfer.getData("application/x-zukx-block");
        const file = event.dataTransfer.files[0];
        if (source) {
          event.preventDefault();
          drop(source);
        } else if (file && block.type === "image") {
          event.preventDefault();
          void setImage(file);
        }
      }}
    >
      {!readOnly && (
        <div className={styles.blockActions}>
          <span
            draggable
            className={styles.grip}
            aria-hidden="true"
            onDragStart={(event) => {
              event.dataTransfer.setData("application/x-zukx-block", block.id);
              event.dataTransfer.effectAllowed = "move";
            }}
          >
            <GripVertical size={15} />
          </span>
          <button
            type="button"
            aria-label="Insert box below"
            title="Insert box below"
            onClick={() => insert([newBlock()])}
          >
            <Plus size={14} />
          </button>
          <select
            aria-label={"Change " + label + " type"}
            value={block.type}
            onChange={(event) => changeType(event.target.value as BlockType)}
          >
            {blockTypes.map(([value, name]) => (
              <option value={value} key={value}>
                {name}
              </option>
            ))}
          </select>
          <button
            type="button"
            aria-label="Move up"
            title="Move up"
            disabled={first}
            onClick={() => move(-1)}
          >
            <ArrowUp size={14} />
          </button>
          <button
            type="button"
            aria-label="Move down"
            title="Move down"
            disabled={last}
            onClick={() => move(1)}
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
                onClick={() => updateTable(rows.slice(0, -1))}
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
                onClick={() => updateTable(rows.map((row) => row.slice(0, -1)))}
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
                  requestAnimationFrame(() => textarea.current?.focus());
                }
              }}
            />
          ) : (
            <textarea
              data-block-field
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
              rows={Math.min(
                16,
                Math.max(1, (block.text ?? "").split("\n").length),
              )}
              onFocus={() => setEditing(true)}
              onBlur={() => setEditing(false)}
              onChange={(event) => {
                if (
                  block.type === "text" &&
                  !block.text &&
                  event.target.value === "/"
                ) {
                  setQuery("");
                  setSelected(0);
                } else
                  change({ text: event.target.value, richText: undefined });
              }}
              onPaste={readOnly ? undefined : handlePaste}
              onKeyDown={(event) => {
                if (
                  !readOnly &&
                  event.altKey &&
                  (event.key === "ArrowUp" || event.key === "ArrowDown")
                ) {
                  event.preventDefault();
                  move(event.key === "ArrowUp" ? -1 : 1);
                }
              }}
            />
          )}
        </>
      )}
      {query !== null && (
        <div className={styles.picker}>
          <input
            ref={search}
            type="search"
            aria-label="Find a block"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setSelected(0);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                setQuery(null);
                textarea.current?.focus();
              }
              if (event.key === "Enter" && filtered[selected]) {
                event.preventDefault();
                choose(filtered[selected][0]);
              }
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                const delta = event.key === "ArrowDown" ? 1 : -1;
                setSelected(
                  Math.max(0, Math.min(filtered.length - 1, selected + delta)),
                );
              }
            }}
          />
          <div role="listbox" aria-label="Block types">
            {filtered.map(([value, name], index) => (
              <button
                key={value}
                type="button"
                role="option"
                aria-selected={selected === index}
                onClick={() => choose(value)}
              >
                {name}
              </button>
            ))}
          </div>
          {!filtered.length && <p role="status">No matching blocks.</p>}
        </div>
      )}
    </div>
  );
}
