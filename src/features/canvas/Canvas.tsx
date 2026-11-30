"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { ArrowLeft, CircleHelp, Settings2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useStore } from "zustand";
import { PublicationControls } from "@/features/publishing/PublicationControls";
import type { Post } from "@/features/posts/posts";
import { safeHttpUrl } from "@/shared/ui/SafeEmbed";
import { BlockEditor } from "./BlockEditor";
import {
  newBlock,
  wordCount,
  type Block,
  type BlockType,
} from "./blocks/block-registry";
import { createCanvasStore } from "./canvas-store";
import { CanvasToolbar } from "./CanvasToolbar";
import { formatSelection, type Format } from "./selection-format";
import { SaveStatus } from "./SaveStatus";
import { documentOf } from "./persistence/draft-save";
import { useDraftSave } from "./persistence/use-draft-save";
import styles from "./canvas.module.css";

export function Canvas({
  post,
  previewLive = false,
}: {
  post: Post;
  previewLive?: boolean;
}) {
  const router = useRouter();
  const [store] = useState(() => createCanvasStore(documentOf(post)));
  const { draft, past, future, edit, undo, redo } = useStore(store);
  const [active, setActive] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [theme, setTheme] = useState("light");
  const [palette, setPalette] = useState("green");
  const [width, setWidth] = useState("standard");
  const [pattern, setPattern] = useState("dots");
  const [spacing, setSpacing] = useState("regular");
  const [contrast, setContrast] = useState("normal");
  const dialog = useRef<HTMLDialogElement>(null);
  const help = useRef<HTMLDialogElement>(null);
  const [linkSelection, setLinkSelection] = useState<{
    id: string;
    start: number;
    end: number;
  } | null>(null);
  const [link, setLink] = useState("");
  const { saver, state: saving } = useDraftSave(post, store);
  const recovery = saving.recovery;
  const readOnly = saving.readOnly || !!recovery;
  const [decision, setDecision] = useState<"load" | "keep" | "leave" | null>(
    null,
  );

  function focus(id: string) {
    requestAnimationFrame(() =>
      document
        .getElementById("block-" + id)
        ?.querySelector<HTMLElement>("[data-block-field]")
        ?.focus(),
    );
  }

  function change(id: string, update: Partial<Block>) {
    if (readOnly) return;
    edit((value) => ({
      ...value,
      blocks: value.blocks.map((block) =>
        block.id === id &&
        (update.assetId === undefined || block.type === "image")
          ? { ...block, ...update }
          : block,
      ),
    }));
  }

  function type(id: string, kind: BlockType) {
    if (readOnly) return;
    edit((value) => ({
      ...value,
      blocks: value.blocks.map((block) => {
        if (block.id !== id || kind === block.type) return block;
        const next = newBlock(kind, id);
        return typeof next.text === "string" && typeof block.text === "string"
          ? { ...next, text: block.text, richText: block.richText }
          : next;
      }),
    }));
  }

  function insert(id: string | null, additions: Block[], replace = false) {
    if (readOnly || !additions.length) return;
    edit((value) => {
      const index =
        id === null ? -1 : value.blocks.findIndex((block) => block.id === id);
      const blocks = [...value.blocks];
      if (index < 0) blocks.push(...additions);
      else
        blocks.splice(index + (replace ? 0 : 1), replace ? 1 : 0, ...additions);
      return { ...value, blocks };
    });
    focus(additions[0].id);
  }

  function remove(id: string) {
    if (readOnly) return;
    const index = draft.blocks.findIndex((block) => block.id === id);
    const remaining = draft.blocks.filter((block) => block.id !== id);
    if (!remaining.length) remaining.push(newBlock());
    edit((value) => ({ ...value, blocks: remaining }));
    focus(remaining[Math.min(index, remaining.length - 1)].id);
  }

  function reorder(from: string, to: string) {
    if (readOnly || from === to) return;
    edit((value) => {
      const start = value.blocks.findIndex((block) => block.id === from);
      const end = value.blocks.findIndex((block) => block.id === to);
      if (start < 0 || end < 0) return value;
      const blocks = [...value.blocks];
      const [block] = blocks.splice(start, 1);
      blocks.splice(end, 0, block);
      return { ...value, blocks };
    });
  }

  function applyFormat(
    id: string,
    start: number,
    end: number,
    tag: Format,
    href?: string,
  ) {
    const selected = draft.blocks.find((block) => block.id === id);
    if (!selected?.text || start === end) return;
    change(id, {
      richText: formatSelection(
        selected.text,
        selected.richText,
        start,
        end,
        tag,
        href,
      ),
    });
    focus(id);
  }

  function format(tag: Format) {
    if (!active || readOnly) return;
    const field = document
      .getElementById("block-" + active)
      ?.querySelector<HTMLTextAreaElement>("textarea");
    if (!field || field.selectionStart === field.selectionEnd) {
      setNotice("Select text in a block before formatting.");
      return;
    }
    const { selectionStart: start, selectionEnd: end } = field;
    if (tag === "a") {
      setLinkSelection({ id: active, start, end });
      setLink("");
      return;
    }
    applyFormat(active, start, end, tag);
  }

  function onShortcut(event: KeyboardEvent<HTMLDivElement>) {
    if (readOnly || !(event.ctrlKey || event.metaKey) || event.altKey) return;
    switch (event.key.toLowerCase()) {
      case "s":
        event.preventDefault();
        void saver.flush();
        break;
      case "z":
        event.preventDefault();
        (event.shiftKey ? redo : undo)();
        break;
      case "y":
        event.preventDefault();
        redo();
        break;
      case "b":
        event.preventDefault();
        format("strong");
        break;
      case "i":
        event.preventDefault();
        format("em");
        break;
      case "u":
        event.preventDefault();
        format("u");
        break;
      case "k":
        event.preventDefault();
        format("a");
        break;
      case "enter":
        event.preventDefault();
        insert(active, [newBlock()]);
        break;
    }
  }

  const activeBlock = draft.blocks.find((block) => block.id === active);
  const headings = draft.blocks.filter(
    (block) =>
      ["heading", "subheading"].includes(block.type) && block.text?.trim(),
  );

  return (
    <div
      className={styles.surface}
      data-zukx-surface="workspace"
      data-theme={theme}
      data-palette={palette}
      data-pattern={pattern}
      data-spacing={spacing}
      data-contrast={contrast}
      onKeyDown={onShortcut}
    >
      <header className={styles.header}>
        <Link
          href="/posts"
          onClick={(event) => {
            if (!saver.dirty) return;
            event.preventDefault();
            void saver.flush().then((saved) => {
              if (saved) router.push("/posts");
              else setDecision("leave");
            });
          }}
        >
          <ArrowLeft size={17} />
          Posts
        </Link>
        {saving.readOnly && <span>Archived · Read-only</span>}
        <SaveStatus status={saving.status} retry={() => void saver.flush()} />
        <button
          type="button"
          onClick={() => void saver.flush()}
          disabled={
            readOnly ||
            saving.status === "saving" ||
            saving.status === "conflict"
          }
        >
          Save
        </button>
        <PublicationControls
          id={post.id}
          previewLive={previewLive}
          revision={saving.revision}
          status={saving.postStatus}
          draft={draft}
          theme={theme}
          readOnly={readOnly || saving.status === "conflict"}
          saver={saver}
          updateDraft={(settings) =>
            edit((current) => ({ ...current, ...settings }))
          }
        />
        <details className={styles.settings}>
          <summary>
            <Settings2 size={17} />
            Appearance
          </summary>
          <div className={styles.settingsPanel}>
            <label>
              Theme
              <select
                value={theme}
                onChange={(event) => setTheme(event.target.value)}
              >
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </select>
            </label>
            <label>
              Palette
              <select
                value={palette}
                onChange={(event) => setPalette(event.target.value)}
              >
                <option value="green">Green</option>
                <option value="mono">Monochrome</option>
                <option value="blue">Blue</option>
              </select>
            </label>
            <label>
              Canvas width
              <select
                value={width}
                onChange={(event) => setWidth(event.target.value)}
              >
                <option value="standard">Standard</option>
                <option value="wide">Full width</option>
              </select>
            </label>
            <label>
              Background
              <select
                value={pattern}
                onChange={(event) => setPattern(event.target.value)}
              >
                <option value="dots">Dots</option>
                <option value="grid">Grid</option>
                <option value="plain">Plain</option>
              </select>
            </label>
            {pattern !== "plain" && (
              <>
                <label>
                  Pattern spacing
                  <select
                    value={spacing}
                    onChange={(event) => setSpacing(event.target.value)}
                  >
                    <option value="compact">Compact</option>
                    <option value="regular">Regular</option>
                    <option value="spacious">Spacious</option>
                  </select>
                </label>
                <label>
                  Pattern contrast
                  <select
                    value={contrast}
                    onChange={(event) => setContrast(event.target.value)}
                  >
                    <option value="subtle">Subtle</option>
                    <option value="normal">Normal</option>
                    <option value="strong">Strong</option>
                  </select>
                </label>
              </>
            )}
          </div>
        </details>
        <button
          type="button"
          aria-label="Keyboard shortcuts"
          title="Keyboard shortcuts"
          onClick={() => help.current?.showModal()}
        >
          <CircleHelp size={18} />
        </button>
      </header>
      <CanvasToolbar
        count={wordCount(draft.blocks)}
        add={() => insert(active, [newBlock()])}
        undo={undo}
        redo={redo}
        canUndo={past.length > 0}
        canRedo={future.length > 0}
        edit={!readOnly}
        format={format}
        align={(alignment) => {
          if (activeBlock?.text !== undefined)
            change(activeBlock.id, { alignment });
        }}
        dropCap={() => {
          if (activeBlock?.type === "text")
            change(activeBlock.id, { dropCap: !activeBlock.dropCap });
        }}
        outline={() => dialog.current?.showModal()}
      />
      {recovery && (
        <section className={styles.notice} aria-label="Local draft recovery">
          <p>You have unsaved edits from this browser.</p>
          <button
            type="button"
            onClick={() => {
              saver.recover(recovery);
            }}
          >
            Recover edits
          </button>
          <button
            type="button"
            onClick={() => {
              saver.dismissRecovery();
            }}
          >
            Discard recovery copy
          </button>
        </section>
      )}
      {saving.status === "conflict" && !decision && (
        <section className={styles.notice} aria-label="Draft conflict">
          <p>A newer draft is available. Your edits are still here.</p>
          <button type="button" onClick={() => setDecision("load")}>
            Load newer
          </button>
          <button
            type="button"
            onClick={() => setDecision("keep")}
            disabled={saving.readOnly}
          >
            Save my version
          </button>
        </section>
      )}
      {decision && (
        <section className={styles.notice} aria-label="Confirm draft decision">
          <p>
            {decision === "load"
              ? "Replace your local edits with the newer draft?"
              : decision === "keep"
                ? "Replace the newer draft with your local edits?"
                : "Your edits haven’t saved. Return to Posts with a local recovery copy?"}
          </p>
          <button
            type="button"
            onClick={() => {
              if (decision === "load") saver.loadNewer();
              else if (decision === "keep") void saver.keepLocal();
              else router.push("/posts");
              setDecision(null);
            }}
          >
            Confirm
          </button>
          <button type="button" onClick={() => setDecision(null)}>
            Cancel
          </button>
        </section>
      )}
      {notice && (
        <p className={styles.notice} role="status">
          {notice}{" "}
          <button type="button" onClick={() => setNotice("")}>
            Dismiss
          </button>
        </p>
      )}
      {linkSelection && (
        <form
          className={styles.notice}
          onSubmit={(event) => {
            event.preventDefault();
            const url = safeHttpUrl(link);
            if (!url) {
              setNotice("Enter a valid HTTP or HTTPS link.");
              return;
            }
            applyFormat(
              linkSelection.id,
              linkSelection.start,
              linkSelection.end,
              "a",
              url,
            );
            setLinkSelection(null);
            setNotice("");
          }}
        >
          <label>
            Link URL{" "}
            <input
              autoFocus
              type="url"
              required
              value={link}
              onChange={(event) => setLink(event.target.value)}
            />
          </label>
          <button type="submit">Apply</button>
          <button
            type="button"
            onClick={() => {
              focus(linkSelection.id);
              setLinkSelection(null);
            }}
          >
            Cancel
          </button>
        </form>
      )}
      <main className={styles.sheet} data-width={width}>
        <input
          className={styles.title}
          aria-label="Post title"
          placeholder="Untitled post"
          maxLength={180}
          readOnly={readOnly}
          value={draft.title}
          onChange={(event) =>
            edit((value) => ({ ...value, title: event.target.value }))
          }
        />
        {draft.blocks.map((block, index) => (
          <BlockEditor
            key={block.id}
            block={block}
            readOnly={readOnly}
            first={index === 0}
            last={index === draft.blocks.length - 1}
            change={(update) => change(block.id, update)}
            changeType={(kind) => type(block.id, kind)}
            insert={(additions, replace) =>
              insert(block.id, additions, replace)
            }
            remove={() => remove(block.id)}
            move={(direction) => {
              const target = draft.blocks[index + direction];
              if (target) reorder(block.id, target.id);
            }}
            drop={(source) => reorder(source, block.id)}
            select={() => setActive(block.id)}
            notice={setNotice}
          />
        ))}
      </main>
      <dialog
        className={styles.dialog}
        ref={dialog}
        aria-labelledby="outline-title"
      >
        <h2 id="outline-title">Outline</h2>
        {headings.length ? (
          <ol>
            {headings.map((block) => (
              <li key={block.id}>
                <button
                  type="button"
                  onClick={() => {
                    dialog.current?.close();
                    focus(block.id);
                  }}
                >
                  {block.text}
                </button>
              </li>
            ))}
          </ol>
        ) : (
          <p>Add headings or subheadings to navigate your post.</p>
        )}
        <form method="dialog">
          <button>Close</button>
        </form>
      </dialog>
      <dialog
        className={styles.dialog}
        ref={help}
        aria-labelledby="shortcuts-title"
      >
        <h2 id="shortcuts-title">Keyboard shortcuts</h2>
        <dl>
          <dt>Add a box</dt>
          <dd>Ctrl or Cmd + Enter</dd>
          <dt>Block picker</dt>
          <dd>/ in an empty Text block</dd>
          <dt>Move a block</dt>
          <dd>Alt + Up or Down</dd>
          <dt>Undo / redo</dt>
          <dd>Ctrl or Cmd + Z / Shift + Z</dd>
          <dt>Bold / italic / underline / link</dt>
          <dd>Ctrl or Cmd + B / I / U / K</dd>
        </dl>
        <form method="dialog">
          <button>Close</button>
        </form>
      </dialog>
    </div>
  );
}
