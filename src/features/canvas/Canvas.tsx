"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
} from "react";
import {
  ArrowUpDown,
  Bold,
  Code2,
  Compass,
  CornerDownLeft,
  Italic,
  Keyboard,
  LayoutGrid,
  LayoutList,
  Link2,
  ListTree,
  Lock,
  Moon,
  PanelLeft,
  Redo2,
  Slash,
  Sparkles,
  Sun,
  Undo2,
  X,
} from "lucide-react";
import type { Driver } from "driver.js";
import Image from "next/image";
import Link from "next/link";
import { Spinner } from "@/shared/ui/loading/LoadingPrimitives";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useStore } from "zustand";
import { trackEvent } from "@/shared/analytics/ga";
import { PublicationControls } from "@/features/publishing/PublicationControls";
import { PublicationModal } from "@/features/publishing/PublicationModal";
import { ReaderPreview } from "@/features/publishing/ReaderPreview";
import { readPublication } from "@/features/publishing/publication-client";
import {
  changePostStatus,
  createPost,
  type LifecycleAction,
} from "@/features/posts/post-client";
import type { Post } from "@/features/posts/posts";
import { wallPath } from "@/features/reader/reader-links";
import {
  scrollToOutlineTarget,
  stopActiveOutlineScroll,
} from "@/shared/outline-scroll";
import { projectDraft } from "@/shared/reader/project-draft";
import { playDeleteSound, prepareAudio } from "@/shared/sound";
import { FeaturesBentoModal } from "@/shared/ui/FeaturesBentoModal";
import {
  isProductTourPending,
  markProductTourCompleted,
  startCanvasTour,
} from "@/shared/ui/product-tour";
import {
  revealTheme,
  setWorkspaceAppearance,
  useWorkspaceAppearance,
} from "@/shared/workspace-appearance";
import { BlockEditor, type DropSide } from "./BlockEditor";
import {
  authorOnly,
  newBlock,
  wordCount,
  type Block,
  type BlockType,
} from "./blocks/block-registry";
import { escapeText } from "./clipboard";
import { createCanvasStore } from "./canvas-store";
import { CanvasToolbar } from "./CanvasToolbar";
import { BlockPicker } from "./BlockPicker";
import {
  isMediaType,
  MediaInsertDialog,
  type MediaType,
} from "./MediaInsertDialog";
import { insertStyles, textStyles } from "./blocks/block-choices";
import { QuickFormat } from "./QuickFormat";
import { EditLinkDialog } from "./EditLinkDialog";
import { CanvasAppearance } from "./CanvasAppearance";
import { CanvasFileMenu, type FileAction } from "./CanvasFileMenu";
import { CanvasInsertMenu } from "./CanvasInsertMenu";
import { CanvasMenuItems, type MenuItem } from "./CanvasMenuItems";
import { downloadArticle } from "./article-export";
import {
  ImportError,
  importArticle,
  importableFile,
  importExtensions,
  readFileText,
  type ImportFormat,
} from "./article-import";
import {
  activeFormatsAtSelection,
  formatSelection,
  insertLink,
  relabelLink,
  linkAtSelection,
  splitRichText,
  type Format,
} from "./selection-format";
import { SaveStatus } from "./SaveStatus";
import { documentOf } from "./persistence/draft-save";
import { useDraftSave } from "./persistence/use-draft-save";
import { useTextareaHeight } from "./use-textarea-height";
import styles from "./canvas.module.css";

const editorMenus = [
  "File",
  "Edit",
  "Insert",
  "Format",
  "Tools",
  "Help",
] as const;
type EditorMenu = (typeof editorMenus)[number];
type PickerMode = "insert" | "replace" | "style" | "change";
type PickerRequest = {
  anchor: HTMLElement;
  mode: PickerMode;
  blockId: string | null;
};
type TextSelection = { id: string; text: string; start: number; end: number };
type PositionedSelection = TextSelection & { x: number; y: number };

function narrowOutlineMedia() {
  const breakpoint = getComputedStyle(document.documentElement)
    .getPropertyValue("--zukx-breakpoint-canvas-hide-outline")
    .trim();
  return breakpoint
    ? window.matchMedia?.(`(max-width: ${breakpoint})`)
    : undefined;
}

function subscribeToNarrowOutline(update: () => void) {
  const query = narrowOutlineMedia();
  query?.addEventListener("change", update);
  return () => query?.removeEventListener("change", update);
}

function narrowOutlineSnapshot() {
  return narrowOutlineMedia()?.matches ?? false;
}

const lifecycleLabels = {
  unpublish: {
    label: "Unpublish",
    detail:
      "The public version will be removed and the working draft will stay editable.",
    success: "Post unpublished.",
  },
  archive: {
    label: "Archive",
    detail:
      "The post will become read-only and any public version will be removed.",
    success: "Post archived.",
  },
  restore: {
    label: "Restore",
    detail: "The post will reopen as an editable draft.",
    success: "Post restored.",
  },
  delete: {
    label: "Delete",
    detail: "The draft and any public version will be permanently removed.",
    success: "Post deleted.",
  },
};

/** The words a link covers, on one line as the dialog's text field shows them. */
function linkText(text: string, start: number, end: number) {
  return text.slice(start, end).replace(/\n/g, " ");
}

export function Canvas({
  post,
  authorHandle,
  previewLive = false,
  openPublish = false,
  startTour = false,
}: {
  post: Post;
  authorHandle?: string | null;
  previewLive?: boolean;
  openPublish?: boolean;
  startTour?: boolean;
}) {
  const router = useRouter();
  const [store] = useState(() => createCanvasStore(documentOf(post)));
  const { draft, past, future, edit, undo, redo } = useStore(store);
  const [active, setActive] = useState<string | null>(null);
  const [picker, setPicker] = useState<PickerRequest | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    id: string;
    side: DropSide;
  } | null>(null);
  const dragSource = useRef<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [mediaInsert, setMediaInsert] = useState<{
    kind: MediaType;
    blockId: string | null;
    replace: boolean;
    anchor: HTMLElement;
  } | null>(null);
  const appearance = useWorkspaceAppearance();
  const { theme, palette, width, pattern, spacing, contrast } = appearance;
  const [standardOutline, setStandardOutline] = useState(true);
  const [wideOutline, setWideOutline] = useState(false);
  const [narrowOutline, setNarrowOutline] = useState(false);
  const narrow = useSyncExternalStore(
    subscribeToNarrowOutline,
    narrowOutlineSnapshot,
    () => false,
  );
  const floatingOutline = width === "wide" || narrow;
  const outlineVisible =
    width === "wide" ? wideOutline : narrow ? narrowOutline : standardOutline;
  const [titleAboveChrome, setTitleAboveChrome] = useState(false);
  const surface = useRef<HTMLDivElement>(null);
  const chrome = useRef<HTMLDivElement>(null);
  const [mobileCommands, setMobileCommands] = useState(false);
  const [menu, setMenu] = useState<EditorMenu | null>(null);
  const menuButtons = useRef<
    Partial<Record<EditorMenu, HTMLButtonElement | null>>
  >({});
  const mobileMenuButton = useRef<HTMLButtonElement>(null);
  const pendingPost = useRef<Partial<Record<"new" | "copy", string>>>({});
  const [fileBusy, setFileBusy] = useState(false);
  const importInput = useRef<HTMLInputElement>(null);
  const importFormat = useRef<ImportFormat>("markdown");
  const [lifecycle, setLifecycle] = useState<LifecycleAction | null>(null);
  const [printPreview, setPrintPreview] = useState<{
    opener: HTMLElement | null;
  } | null>(null);
  const [featuresOpen, setFeaturesOpen] = useState(false);
  const [manualLink, setManualLink] = useState<string | null>(null);
  const help = useRef<HTMLDialogElement>(null);
  const tourRef = useRef<Driver | null>(null);
  const autoTourStarted = useRef(false);
  const title = useRef<HTMLTextAreaElement>(null);
  useTextareaHeight(title, draft.title);
  useEffect(() => {
    const cancelDrop = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        dragSource.current = null;
        setDropTarget(null);
      }
    };
    window.addEventListener("keydown", cancelDrop);
    return () => {
      window.removeEventListener("keydown", cancelDrop);
      stopActiveOutlineScroll();
      tourRef.current?.destroy();
      tourRef.current = null;
    };
  }, []);

  useEffect(() => {
    const header = chrome.current;
    const field = title.current;
    if (!header || !field) return;
    const updateTitle = () => {
      const boundary = header.getBoundingClientRect().bottom;
      setTitleAboveChrome(
        boundary > 0 && field.getBoundingClientRect().bottom <= boundary,
      );
    };
    const updateLayout = () => {
      surface.current?.style.setProperty(
        "--canvas-chrome-height",
        header.offsetHeight + "px",
      );
      updateTitle();
    };
    updateLayout();
    window.addEventListener("scroll", updateTitle, { passive: true });
    window.addEventListener("resize", updateLayout);
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(updateLayout);
    observer?.observe(header);
    observer?.observe(field);
    return () => {
      window.removeEventListener("scroll", updateTitle);
      window.removeEventListener("resize", updateLayout);
      observer?.disconnect();
    };
  }, []);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const syncKeyboardOffset = () => {
      const offset = Math.max(
        0,
        Math.round(window.innerHeight - vv.height - vv.offsetTop),
      );
      surface.current?.style.setProperty(
        "--visual-keyboard-offset",
        `${offset}px`,
      );
      if (offset > 0 && document.activeElement instanceof HTMLElement) {
        if (document.activeElement.closest("[data-block-field]")) {
          document.activeElement.scrollIntoView({ block: "nearest" });
        }
      }
    };
    syncKeyboardOffset();
    vv.addEventListener("resize", syncKeyboardOffset);
    vv.addEventListener("scroll", syncKeyboardOffset);
    return () => {
      vv.removeEventListener("resize", syncKeyboardOffset);
      vv.removeEventListener("scroll", syncKeyboardOffset);
    };
  }, []);
  const rememberedSelection = useRef<TextSelection | null>(null);
  const [selectionState, setSelectionState] = useState<TextSelection | null>(
    null,
  );
  const [quickSelection, setQuickSelection] =
    useState<PositionedSelection | null>(null);
  const [linkDialog, setLinkDialog] = useState<{
    selection: TextSelection;
    existing: ReturnType<typeof linkAtSelection>;
  } | null>(null);
  const { saver, state: saving } = useDraftSave(post, store);
  const recovery = saving.recovery;
  const [loadingNewer, setLoadingNewer] = useState(false);
  const readOnly = saving.readOnly || !!recovery || fileBusy || loadingNewer;
  const [decision, setDecision] = useState<"load" | "keep" | "leave" | null>(
    null,
  );

  const runProductTour = useCallback(() => {
    tourRef.current?.destroy();
    tourRef.current = startCanvasTour({
      onComplete: () => {
        if (authorHandle) markProductTourCompleted(authorHandle, "canvas");
        tourRef.current = null;
      },
    });
  }, [authorHandle]);

  useEffect(() => {
    if (autoTourStarted.current) return;
    if (openPublish || previewLive || recovery) return;
    if (
      !startTour &&
      !(authorHandle && isProductTourPending(authorHandle, "canvas"))
    ) {
      return;
    }
    let disposed = false;
    const frame = requestAnimationFrame(() => {
      if (disposed || autoTourStarted.current) return;
      autoTourStarted.current = true;
      if (typeof window !== "undefined") {
        const url = new URL(window.location.href);
        if (url.searchParams.has("tour")) {
          url.searchParams.delete("tour");
          window.history.replaceState(null, "", url.pathname + url.search);
        }
      }
      runProductTour();
    });
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      tourRef.current?.destroy();
      tourRef.current = null;
    };
  }, [
    authorHandle,
    openPublish,
    previewLive,
    recovery,
    runProductTour,
    startTour,
  ]);

  function closeMenu() {
    const opener = mobileCommands
      ? mobileMenuButton.current
      : menu && menuButtons.current[menu];
    opener?.focus();
    setMenu(null);
    setMobileCommands(false);
    return opener ?? null;
  }

  async function createFromCanvas(action: "new" | "copy") {
    setFileBusy(true);
    try {
      if (saver.dirty && !(await saver.flush())) {
        toast.warning(
          "Save your current edits before opening another article.",
        );
        return;
      }
      const id = (pendingPost.current[action] ??= crypto.randomUUID());
      const created = await createPost(
        id,
        action === "copy"
          ? { id: post.id, revision: saver.state.revision }
          : undefined,
      );
      trackEvent("draft_created", {
        entry_point: action === "copy" ? "canvas_copy" : "canvas_new",
      });
      router.push("/posts/" + created.id);
      delete pendingPost.current[action];
    } catch {
      toast.error(
        action === "new"
          ? "The new draft could not be created."
          : "The copy could not be created. Check that you have the latest draft and try again.",
      );
    } finally {
      setFileBusy(false);
    }
  }

  async function confirmLifecycle(action: LifecycleAction) {
    const readyAudio = action === "delete" ? prepareAudio() : null;
    setFileBusy(true);
    try {
      if (!(await saver.flush())) {
        setLifecycle(null);
        toast.warning(
          "Save your current edits before changing this post’s status.",
        );
        return;
      }
      const saved = await changePostStatus(
        post.id,
        saver.state.revision,
        action,
      );
      trackEvent("post_lifecycle_changed", { action, source: "canvas" });
      if (saved) {
        saver.acknowledgeLifecycle(saved);
        setLifecycle(null);
        toast.success(lifecycleLabels[action].success);
      } else {
        if (action === "delete") playDeleteSound(readyAudio);
        router.push("/");
      }
    } catch (error) {
      setLifecycle(null);
      void saver.refresh();
      toast.error(
        error instanceof Error
          ? error.message
          : "The post status could not be changed.",
      );
    } finally {
      setFileBusy(false);
    }
  }

  async function copyLink(action: "wall" | "public") {
    try {
      const url =
        action === "wall" && authorHandle
          ? new URL(wallPath(authorHandle), window.location.origin).href
          : (await readPublication(post.id))?.publicUrl;
      if (!url) {
        toast.warning("This post has no shareable public link.");
        return;
      }
      try {
        await navigator.clipboard.writeText(url);
        toast.success(
          action === "wall" ? "Wall link copied." : "Public link copied.",
        );
      } catch {
        setManualLink(url);
        toast.warning("Clipboard unavailable. Copy the link from the dialog.");
      }
    } catch {
      toast.error("The link could not be loaded. Try again.");
    }
  }

  function runFileAction(action: FileAction) {
    const opener = closeMenu();
    switch (action) {
      case "save":
        void saver.flush();
        break;
      case "new":
      case "copy":
        void createFromCanvas(action);
        break;
      case "wall":
      case "public":
        void copyLink(action);
        break;
      case "pdf":
        setPrintPreview({ opener });
        break;
      case "markdown":
      case "txt":
        downloadArticle(store.getState().draft, action);
        break;
      case "import-markdown":
      case "import-txt":
        chooseImport(action === "import-markdown" ? "markdown" : "txt");
        break;
      case "unpublish":
      case "archive":
      case "delete":
        setLifecycle(action);
        break;
    }
  }

  function chooseImport(format: ImportFormat) {
    const input = importInput.current;
    if (readOnly || !input) return;
    importFormat.current = format;
    input.accept = [
      ...importExtensions[format],
      format === "markdown" ? "text/markdown" : "text/plain",
    ].join(",");
    // Clearing the value lets the same file be picked again.
    input.value = "";
    input.click();
  }

  async function importFile(file: File) {
    const format = importFormat.current;
    const problem = importableFile(file, format);
    if (problem) {
      toast.error(problem);
      return;
    }
    let source: string;
    try {
      source = await readFileText(file);
    } catch {
      toast.error("The file couldn’t be read. Try again.");
      return;
    }
    if (readOnly) return;
    const current = store.getState().draft;
    const blank = current.blocks.every(
      (block) => block.type === "text" && !block.text?.trim(),
    );
    let result;
    try {
      result = importArticle(source, format, {
        takeTitle: !current.title.trim(),
        fileName: file.name,
      });
    } catch (error) {
      toast.error(
        error instanceof ImportError
          ? error.message
          : "The file couldn’t be imported.",
      );
      return;
    }
    const { blocks: imported, title: importedTitle, omitted } = result;
    if (!imported.length) {
      toast.warning("The file has no text to import.");
      return;
    }
    const anchor = current.blocks.some((block) => block.id === active)
      ? active
      : null;
    edit((value) => {
      let blocks: typeof value.blocks;
      if (blank) {
        blocks = imported;
      } else {
        const index = anchor
          ? value.blocks.findIndex((block) => block.id === anchor)
          : -1;
        blocks = [...value.blocks];
        blocks.splice(index < 0 ? blocks.length : index + 1, 0, ...imported);
      }
      return {
        ...value,
        title:
          importedTitle && !value.title.trim() ? importedTitle : value.title,
        blocks,
      };
    });
    focus(imported[0].id, 0);
    document
      .getElementById("block-" + imported[0].id)
      ?.scrollIntoView?.({ block: "center" });
    toast.success("Imported “" + file.name + "”.");
    if (omitted)
      toast.warning(
        "Images in the file weren’t imported. Add them with Insert → Image.",
      );
  }

  function focus(
    id: string,
    caret?: number,
    preventScroll = false,
    end = caret,
  ) {
    requestAnimationFrame(() => {
      const root = document.getElementById("block-" + id);
      if (!root) return;
      const field =
        root.querySelector<HTMLElement>("[data-block-field]") ?? root;
      field.focus({ preventScroll });
      if (caret === undefined) return;
      const activeTextarea =
        field instanceof HTMLTextAreaElement
          ? field
          : root.querySelector<HTMLTextAreaElement>(
              "textarea[data-block-field]",
            );
      if (activeTextarea) {
        activeTextarea.setSelectionRange(caret, end ?? caret);
      } else {
        // A focused rich preview swaps to a textarea before the next frame.
        requestAnimationFrame(() =>
          root
            .querySelector<HTMLTextAreaElement>("textarea[data-block-field]")
            ?.setSelectionRange(caret, end ?? caret),
        );
      }
    });
  }

  function jumpTo(id: string) {
    const target = document.getElementById("block-" + id);
    if (!target) return;
    if (width === "wide") setWideOutline(false);
    else if (narrow) setNarrowOutline(false);
    scrollToOutlineTarget(target);
    focus(id, undefined, true);
  }

  function toggleOutline() {
    if (width === "wide") setWideOutline(!wideOutline);
    else if (narrow) setNarrowOutline(!narrowOutline);
    else setStandardOutline(!standardOutline);
  }

  function changeTitle(input: string) {
    if (readOnly) return;
    const title = input.replace(/[\r\n]+/g, " ");
    edit(
      (value) => (value.title === title ? value : { ...value, title }),
      "title",
    );
  }

  function change(id: string, update: Partial<Block>, typing = false) {
    if (readOnly) return;
    edit(
      (value) => ({
        ...value,
        blocks: value.blocks.map((block) =>
          block.id === id &&
          (update.assetId === undefined || block.type === "image")
            ? { ...block, ...update }
            : block,
        ),
      }),
      typing ? "block:" + id : undefined,
    );
  }

  function type(id: string, kind: BlockType) {
    if (readOnly) return;
    edit((value) => ({
      ...value,
      blocks: value.blocks.map((block) => {
        if (block.id !== id || kind === block.type) return block;
        const next = newBlock(kind, id);
        return typeof next.text === "string" && typeof block.text === "string"
          ? {
              ...next,
              text: block.text,
              richText: block.richText,
              alignment: block.alignment,
            }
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

  function openBlockPicker(
    anchor: HTMLElement,
    mode: PickerMode,
    blockId: string | null,
  ) {
    if (readOnly) return;
    setPicker((current) =>
      current?.anchor === anchor && current.mode === mode
        ? null
        : { anchor, mode, blockId },
    );
  }

  function chooseBlock(kind: BlockType) {
    if (!picker || readOnly) return;
    const { mode, blockId } = picker;
    setPicker(null);
    if ((mode === "style" || mode === "change") && blockId) {
      type(blockId, kind);
      focus(blockId);
    } else {
      insertChoice(kind, blockId, mode === "replace", picker.anchor);
    }
  }

  function insertChoice(
    kind: BlockType,
    blockId: string | null,
    replace: boolean,
    anchor: HTMLElement | null,
  ) {
    if (readOnly) return;
    if (anchor && isMediaType(kind) && kind !== "image")
      setMediaInsert({ kind, blockId, replace, anchor });
    else insert(blockId, [newBlock(kind)], replace);
  }

  function confirmMedia(block: Block) {
    if (!mediaInsert || readOnly) return;
    const { blockId, replace } = mediaInsert;
    setMediaInsert(null);
    const target = store
      .getState()
      .draft.blocks.find(({ id }) => id === blockId);
    if (
      blockId &&
      (!target || (replace && (target.type !== "text" || target.text)))
    ) {
      toast.warning(
        "The insertion point changed. Choose a block and try again.",
      );
      return;
    }
    insert(blockId, [block], replace);
  }
  function remove(id: string) {
    if (readOnly) return;
    const index = draft.blocks.findIndex((block) => block.id === id);
    const remaining = draft.blocks.filter((block) => block.id !== id);
    if (!remaining.length) remaining.push(newBlock());
    edit((value) => ({ ...value, blocks: remaining }));
    playDeleteSound();
    focus(remaining[Math.min(index, remaining.length - 1)].id);
  }

  function split(block: Block, text: string, start: number, end: number) {
    if (readOnly) return;
    if (authorOnly(block)) {
      insert(block.id, [newBlock()]);
      return;
    }
    const [leading, trailing] = splitRichText(text, block.richText, start, end);
    // A list item continues the list; anything else starts a text block.
    const list =
      block.type === "numbered-list" || block.type === "bulleted-list";
    const next = {
      ...newBlock(list ? block.type : "text"),
      ...(list && block.alignment && { alignment: block.alignment }),
      text: text.slice(end),
      richText: trailing,
    };
    edit((value) => ({
      ...value,
      blocks: value.blocks.flatMap((current) =>
        current.id === block.id
          ? [
              { ...current, text: text.slice(0, start), richText: leading },
              next,
            ]
          : [current],
      ),
    }));
    focus(next.id, 0);
  }

  function join(index: number) {
    if (readOnly) return false;
    const block = draft.blocks[index];
    const previous = draft.blocks[index - 1];
    if (
      !previous ||
      previous.type === "code" ||
      authorOnly(previous) ||
      typeof previous.text !== "string" ||
      typeof block.text !== "string" ||
      (block.type !== "text" && block.type !== previous.type)
    )
      return false;

    const caret = previous.text.length;
    const richText =
      previous.richText || block.richText
        ? (previous.richText ?? escapeText(previous.text)) +
          (block.richText ?? escapeText(block.text))
        : undefined;
    const joined = { ...previous, text: previous.text + block.text, richText };
    edit((value) => ({
      ...value,
      blocks: value.blocks
        .filter((current) => current.id !== block.id)
        .map((current) => (current.id === previous.id ? joined : current)),
    }));
    focus(previous.id, caret);
    return true;
  }

  /** Deletes an empty block, unless it is the only one, and puts the caret at the end of the one above. */
  function removeEmpty(index: number) {
    if (readOnly || draft.blocks.length === 1) return false;
    const { id } = draft.blocks[index];
    // The first block has nothing above it, so the caret moves to the start of the next.
    const target = draft.blocks[index - 1] ?? draft.blocks[index + 1];
    edit((value) => ({
      ...value,
      blocks: value.blocks.filter((block) => block.id !== id),
    }));
    playDeleteSound();
    focus(target.id, index ? target.text?.length : 0);
    return true;
  }

  function reorder(from: string, to: string, side?: DropSide) {
    if (readOnly || from === to) return;
    edit((value) => {
      const start = value.blocks.findIndex((block) => block.id === from);
      const end = value.blocks.findIndex((block) => block.id === to);
      if (start < 0 || end < 0) return value;
      const blocks = [...value.blocks];
      const [block] = blocks.splice(start, 1);
      const targetIndex = blocks.findIndex(({ id }) => id === to);
      const destination =
        targetIndex +
        ((side ?? (start < end ? "after" : "before")) === "after" ? 1 : 0);
      if (start === destination) return value;
      blocks.splice(destination, 0, block);
      return { ...value, blocks };
    });
  }

  function selectionOf(id: string, field: HTMLTextAreaElement): TextSelection {
    return {
      id,
      text: field.value,
      start: field.selectionStart,
      end: field.selectionEnd,
    };
  }

  function restoreSelection(selection: TextSelection) {
    focus(selection.id, selection.start, true, selection.end);
  }

  function format(tag: Format, selection?: TextSelection) {
    if (readOnly) return;
    const id = selection?.id ?? active;
    const block = store.getState().draft.blocks.find((item) => item.id === id);
    if (!block || typeof block.text !== "string" || block.type === "code")
      return;
    const field = document
      .getElementById("block-" + id)
      ?.querySelector<HTMLTextAreaElement>("[data-prose-field]");
    const target =
      selection ??
      (field && document.activeElement === field
        ? selectionOf(block.id, field)
        : rememberedSelection.current?.id === id
          ? rememberedSelection.current
          : field
            ? selectionOf(block.id, field)
            : undefined);
    if (
      !target ||
      target.text !== block.text ||
      (tag !== "a" && target.start === target.end)
    ) {
      toast.info("Select text in a block before formatting.");
      return;
    }
    setQuickSelection(null);
    if (tag === "a") {
      setLinkDialog({
        selection: target,
        existing: linkAtSelection(
          block.text,
          block.richText,
          target.start,
          target.end,
        ),
      });
      return;
    }
    const richText = formatSelection(
      block.text,
      block.richText,
      target.start,
      target.end,
      tag,
    );
    if (richText !== block.richText) change(block.id, { richText });
    restoreSelection(target);
  }

  function applyLink(url: string, label: string) {
    if (!linkDialog || readOnly) return;
    const { selection, existing } = linkDialog;
    const block = store
      .getState()
      .draft.blocks.find(({ id }) => id === selection.id);
    setLinkDialog(null);
    if (!block || selection.text !== block.text) {
      toast.warning("The block changed. Select the text and try again.");
      return;
    }
    const { start, end } = existing ?? selection;
    const replacement =
      start === end
        ? insertLink(block.text, block.richText, start, label, url)
        : label !== linkText(block.text, start, end)
          ? relabelLink(block.text, block.richText, start, end, label, url)
          : undefined;
    if (replacement) {
      change(block.id, replacement);
      focus(block.id, start + label.length, true);
    } else {
      change(block.id, {
        richText: formatSelection(
          block.text,
          block.richText,
          start,
          end,
          "a",
          url,
        ),
      });
      restoreSelection(selection);
    }
  }

  function openQuickFormat(field: EventTarget | null, x: number, y: number) {
    if (
      readOnly ||
      !(field instanceof HTMLTextAreaElement) ||
      !field.hasAttribute("data-prose-field")
    )
      return false;
    const id = field.closest("[data-kind]")?.id.slice("block-".length);
    if (
      !id ||
      field.closest("[data-kind]")?.getAttribute("data-kind") === "code" ||
      field.selectionStart === field.selectionEnd
    )
      return false;
    setQuickSelection({ ...selectionOf(id, field), x, y });
    return true;
  }

  function onShortcut(event: KeyboardEvent<HTMLDivElement>) {
    if (event.defaultPrevented) return;
    if (
      event.shiftKey &&
      event.key === "F10" &&
      event.target instanceof HTMLTextAreaElement
    ) {
      const rect = event.target.getBoundingClientRect();
      if (
        openQuickFormat(
          event.target,
          rect.left,
          Math.min(rect.bottom, window.innerHeight - 8),
        )
      ) {
        event.preventDefault();
      }
      return;
    }
    if (
      readOnly ||
      event.nativeEvent.isComposing ||
      !(event.ctrlKey || event.metaKey) ||
      event.altKey
    )
      return;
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
      case "e":
      case "`":
        event.preventDefault();
        format("code");
        break;
      case "k":
        event.preventDefault();
        format("a");
        break;
      case "enter":
        event.preventDefault();
        {
          const anchor = chrome.current?.querySelector<HTMLElement>(
            '[data-picker-trigger="toolbar"]',
          );
          if (anchor) openBlockPicker(anchor, "insert", active);
        }
        break;
    }
  }

  const activeBlock = draft.blocks.find((block) => block.id === active);
  const activeFormats =
    activeBlock &&
    selectionState?.id === activeBlock.id &&
    selectionState.text === (activeBlock.text ?? "")
      ? activeFormatsAtSelection(
          activeBlock.text ?? "",
          activeBlock.richText,
          selectionState.start,
          selectionState.end,
        )
      : undefined;
  const headings = draft.blocks.filter(
    (block) =>
      ["heading", "subheading"].includes(block.type) && block.text?.trim(),
  );
  const words = wordCount(draft.title, draft.blocks);
  const fileDisabled = new Set<FileAction>();
  const lifecycleBlocked =
    !!recovery || fileBusy || saving.status === "conflict";
  if (readOnly || saving.status === "saving" || lifecycleBlocked)
    fileDisabled.add("save");
  if (fileBusy || recovery) fileDisabled.add("new");
  if (lifecycleBlocked) {
    fileDisabled.add("copy");
    fileDisabled.add("delete");
  }
  if (lifecycleBlocked || saving.postStatus !== "published")
    fileDisabled.add("unpublish");
  if (lifecycleBlocked || saving.readOnly) fileDisabled.add("archive");
  if (!authorHandle) fileDisabled.add("wall");
  if (saving.postStatus !== "published") fileDisabled.add("public");
  if (readOnly || lifecycleBlocked) {
    fileDisabled.add("import-markdown");
    fileDisabled.add("import-txt");
  }
  const commandItems: Record<
    Exclude<EditorMenu, "File" | "Insert">,
    MenuItem[]
  > = {
    Edit: [
      {
        label: "Undo edit",
        icon: Undo2,
        select: undo,
        disabled: readOnly || !past.length,
      },
      {
        label: "Redo edit",
        icon: Redo2,
        select: redo,
        disabled: readOnly || !future.length,
      },
    ],
    Format: [
      {
        label: "Bold",
        icon: Bold,
        disabled: readOnly,
        select: () => format("strong"),
      },
      {
        label: "Italic",
        icon: Italic,
        disabled: readOnly,
        select: () => format("em"),
      },
      {
        label: "Inline code",
        icon: Code2,
        disabled: readOnly,
        select: () => format("code"),
      },
      {
        label: "Link",
        icon: Link2,
        disabled: readOnly,
        select: () => format("a"),
      },
    ],
    Tools: [
      {
        label: "Post outline",
        icon: ListTree,
        select: toggleOutline,
      },
    ],
    Help: [
      {
        label: "Show shortcuts",
        icon: Keyboard,
        select: () => help.current?.showModal(),
      },
      {
        label: "Product tour",
        icon: Compass,
        select: runProductTour,
      },
      {
        label: "Features",
        icon: LayoutGrid,
        select: () => setFeaturesOpen(true),
      },
    ],
  };

  return (
    <div
      ref={surface}
      className={styles.surface}
      data-zukx-surface="workspace"
      data-theme={theme}
      data-palette={palette}
      data-pattern={pattern}
      data-spacing={spacing}
      data-contrast={contrast}
      onKeyDown={onShortcut}
      onContextMenu={(event) => {
        if (window.matchMedia?.("(pointer: coarse)").matches) return;
        if (openQuickFormat(event.target, event.clientX, event.clientY))
          event.preventDefault();
      }}
    >
      <div className={styles.chrome} ref={chrome}>
        <header className={styles.header}>
          <Link
            aria-label="Posts"
            href="/"
            onClick={(event) => {
              if (!saver.dirty) return;
              event.preventDefault();
              void saver.flush().then((saved) => {
                if (saved) router.push("/");
                else setDecision("leave");
              });
            }}
          >
            <Image
              className={styles.brand}
              src="/prototype/images/zukx-inkpot.svg"
              width={29}
              height={29}
              alt=""
            />
            <LayoutList size={17} />
            <span>Posts</span>
          </Link>
          {titleAboveChrome && (
            <input
              className={styles.documentTitle}
              aria-label="Toolbar post title"
              placeholder="Untitled post"
              value={draft.title}
              maxLength={180}
              readOnly={readOnly}
              onFocus={() => setActive(null)}
              onChange={(event) => changeTitle(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (
                  event.key === "Enter" &&
                  !event.nativeEvent.isComposing &&
                  !event.ctrlKey &&
                  !event.metaKey &&
                  !event.altKey
                ) {
                  event.currentTarget.blur();
                }
              }}
            />
          )}
          <span className={styles.pill}>{saving.postStatus ?? "draft"}</span>
          {saving.readOnly && (
            <>
              <span>Read-only</span>
              <button
                type="button"
                disabled={lifecycleBlocked}
                onClick={() => setLifecycle("restore")}
              >
                Restore draft
              </button>
            </>
          )}
          <SaveStatus
            status={saving.status}
            retryAttempt={saving.retryAttempt}
            retryExhausted={saving.retryExhausted}
            validationError={saving.validationError}
            retry={() => void saver.flush()}
          />
          <PublicationControls
            id={post.id}
            previewLive={previewLive}
            openPublish={openPublish}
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
        </header>
        <nav
          className={styles.menus}
          aria-label="Editor commands"
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget))
              setMenu(null);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape" && (menu || mobileCommands)) closeMenu();
          }}
        >
          <button
            className={styles.mobileMenu}
            ref={mobileMenuButton}
            aria-expanded={mobileCommands}
            onClick={() => {
              setMobileCommands(!mobileCommands);
              setMenu(null);
            }}
          >
            Menu
          </button>
          <div className={styles.commandList} data-open={mobileCommands}>
            {editorMenus.map((label) => (
              <div key={label} className={styles.command}>
                <button
                  type="button"
                  ref={(button) => {
                    menuButtons.current[label] = button;
                  }}
                  aria-expanded={menu === label}
                  onPointerEnter={(event) => {
                    if (
                      event.pointerType !== "mouse" ||
                      !menu ||
                      menu === label
                    )
                      return;
                    const previous = menuButtons.current[menu]?.parentElement;
                    if (previous?.contains(document.activeElement))
                      event.currentTarget.focus({ preventScroll: true });
                    setMenu(label);
                  }}
                  onClick={() => setMenu(menu === label ? null : label)}
                >
                  {label}
                </button>
                {menu === label && (
                  <div
                    className={styles.commandPanel}
                    data-submenus={
                      label === "File" || label === "Insert" || undefined
                    }
                  >
                    {label === "File" ? (
                      <CanvasFileMenu
                        disabled={fileDisabled}
                        run={runFileAction}
                      />
                    ) : label === "Insert" ? (
                      <CanvasInsertMenu
                        disabled={readOnly}
                        select={(kind) => {
                          closeMenu();
                          insertChoice(
                            kind,
                            active,
                            false,
                            menuButtons.current.Insert ?? null,
                          );
                        }}
                      />
                    ) : (
                      <CanvasMenuItems
                        items={commandItems[label]}
                        onSelect={closeMenu}
                      />
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>

          <CanvasAppearance {...appearance} />
          <button
            className={styles.outlineToggle}
            data-tour="canvas-outline-toggle"
            data-width={width}
            aria-label="Toggle outline"
            aria-pressed={outlineVisible}
            onClick={toggleOutline}
          >
            <PanelLeft size={16} />
          </button>
          <button
            aria-label={
              theme === "light" ? "Use dark theme" : "Use light theme"
            }
            onClick={(event) =>
              revealTheme(event.currentTarget, () =>
                setWorkspaceAppearance(
                  "theme",
                  theme === "light" ? "dark" : "light",
                ),
              )
            }
          >
            {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}
          </button>
        </nav>
        <CanvasToolbar
          add={(anchor) => openBlockPicker(anchor, "insert", active)}
          addOpen={
            picker?.mode === "insert" &&
            picker.anchor.dataset.pickerTrigger === "toolbar"
          }
          undo={undo}
          redo={redo}
          canUndo={past.length > 0}
          canRedo={future.length > 0}
          edit={!readOnly}
          block={activeBlock}
          format={format}
          showStyles={(anchor) =>
            openBlockPicker(anchor, "style", activeBlock?.id ?? null)
          }
          styleOpen={picker?.mode === "style"}
          align={(alignment) => {
            if (activeBlock?.text !== undefined)
              change(activeBlock.id, { alignment });
          }}
          toggleList={(kind) => {
            if (activeBlock)
              type(activeBlock.id, activeBlock.type === kind ? "text" : kind);
          }}
          activeFormats={activeFormats}
        />
      </div>
      {picker && !readOnly && (
        <BlockPicker
          key={picker.mode + ":" + picker.blockId}
          anchor={picker.anchor}
          choices={picker.mode === "style" ? textStyles : insertStyles}
          searchable={picker.mode === "insert" || picker.mode === "replace"}
          select={chooseBlock}
          close={(restore) => {
            setPicker(null);
            if (restore) picker.anchor.focus({ preventScroll: true });
          }}
        />
      )}
      {mediaInsert && !readOnly && (
        <MediaInsertDialog
          kind={mediaInsert.kind}
          confirm={confirmMedia}
          cancel={() => {
            const { anchor } = mediaInsert;
            setMediaInsert(null);
            requestAnimationFrame(() => anchor.focus({ preventScroll: true }));
          }}
        />
      )}
      {quickSelection && !readOnly && (
        <QuickFormat
          x={quickSelection.x}
          y={quickSelection.y}
          format={(tag) => format(tag, quickSelection)}
          activeFormats={
            activeBlock && activeBlock.id === quickSelection.id
              ? activeFormatsAtSelection(
                  activeBlock.text ?? "",
                  activeBlock.richText,
                  quickSelection.start,
                  quickSelection.end,
                )
              : undefined
          }
          close={(restore) => {
            setQuickSelection(null);
            if (restore) restoreSelection(quickSelection);
          }}
        />
      )}
      {linkDialog && (
        <EditLinkDialog
          href={linkDialog.existing?.href}
          text={linkText(
            linkDialog.selection.text,
            (linkDialog.existing ?? linkDialog.selection).start,
            (linkDialog.existing ?? linkDialog.selection).end,
          )}
          apply={applyLink}
          close={() => {
            restoreSelection(linkDialog.selection);
            setLinkDialog(null);
          }}
        />
      )}
      {lifecycle && (
        <PublicationModal
          title={lifecycleLabels[lifecycle].label + " this post?"}
          onClose={() => {
            if (!fileBusy) setLifecycle(null);
          }}
        >
          <div className={styles.lifecycleBody}>
            <p>{lifecycleLabels[lifecycle].detail}</p>
            <div className={styles.lifecycleActions}>
              <button
                type="button"
                disabled={fileBusy}
                onClick={() => setLifecycle(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={fileBusy}
                aria-busy={fileBusy || undefined}
                data-danger={lifecycle === "delete" || undefined}
                onClick={() => void confirmLifecycle(lifecycle)}
              >
                {fileBusy ? (
                  <>
                    <Spinner size={13} />{" "}
                    {lifecycle === "delete" ? "Deleting…" : "Updating…"}
                  </>
                ) : lifecycle === "delete" ? (
                  "Delete post"
                ) : (
                  lifecycleLabels[lifecycle].label
                )}
              </button>
            </div>
          </div>
        </PublicationModal>
      )}
      {manualLink && (
        <PublicationModal title="Copy link" onClose={() => setManualLink(null)}>
          <label className={styles.lifecycleBody}>
            Link
            <input
              value={manualLink}
              readOnly
              onFocus={(event) => event.currentTarget.select()}
            />
          </label>
        </PublicationModal>
      )}
      <input
        ref={importInput}
        type="file"
        hidden
        aria-hidden="true"
        tabIndex={-1}
        data-testid="canvas-import-input"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file) void importFile(file);
        }}
      />
      {printPreview && (
        <ReaderPreview
          article={projectDraft(draft)}
          theme={theme}
          printOnOpen
          returnFocusTo={printPreview.opener}
          onClose={() => setPrintPreview(null)}
        />
      )}
      {featuresOpen && (
        <FeaturesBentoModal
          theme={theme}
          palette={palette}
          onClose={() => setFeaturesOpen(false)}
          onStartTour={runProductTour}
        />
      )}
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
            disabled={loadingNewer}
            onClick={async () => {
              if (decision === "load") {
                setLoadingNewer(true);
                const loaded = await saver.loadNewer();
                setLoadingNewer(false);
                if (!loaded) {
                  toast.error("The newer draft couldn’t be loaded. Try again.");
                  return;
                }
              } else if (decision === "keep") {
                void saver.keepLocal();
              } else {
                router.push("/");
              }
              setDecision(null);
            }}
          >
            {loadingNewer ? "Loading…" : "Confirm"}
          </button>
          <button
            type="button"
            disabled={loadingNewer}
            onClick={() => setDecision(null)}
          >
            Cancel
          </button>
        </section>
      )}
      <div
        className={styles.workspace}
        data-outline={outlineVisible}
        data-floating-outline={floatingOutline}
        data-width={width}
      >
        <aside
          className={styles.rail}
          aria-label="Post outline"
          aria-hidden={!outlineVisible}
          inert={!outlineVisible}
        >
          <strong>
            <ListTree size={16} /> Outline
          </strong>
          <nav className={styles.railList} aria-label="Post headings">
            {headings.length ? (
              headings.map((block) => (
                <button
                  key={block.id}
                  data-depth={block.type === "subheading" ? 2 : 1}
                  onClick={() => jumpTo(block.id)}
                >
                  {block.text}
                </button>
              ))
            ) : (
              <p>Add headings to build an outline.</p>
            )}
          </nav>
        </aside>
        <main className={styles.sheet} data-width={width}>
          <div className={styles.writingColumn} data-tour="canvas-writing">
            <textarea
              ref={title}
              rows={1}
              className={styles.title}
              aria-label="Post title"
              placeholder="Untitled post"
              maxLength={180}
              readOnly={readOnly}
              value={draft.title}
              onFocus={() => setActive(null)}
              onKeyDown={(event) => {
                if (
                  readOnly ||
                  event.nativeEvent.isComposing ||
                  event.key !== "Enter" ||
                  event.ctrlKey ||
                  event.metaKey ||
                  event.altKey
                )
                  return;
                event.preventDefault();
                const first = draft.blocks[0];
                if (first) focus(first.id, 0);
                else insert(null, [newBlock()]);
              }}
              onChange={(event) => changeTitle(event.currentTarget.value)}
            />
            {draft.blocks.map((block, index) => (
              <BlockEditor
                key={block.id}
                block={block}
                readOnly={readOnly}
                active={active === block.id}
                first={index === 0}
                last={index === draft.blocks.length - 1}
                change={(update, typing) => change(block.id, update, typing)}
                openPicker={(anchor, mode) =>
                  openBlockPicker(anchor, mode, block.id)
                }
                split={(text, start, end) => split(block, text, start, end)}
                join={() => join(index)}
                removeEmpty={() => removeEmpty(index)}
                insert={(additions, replace) =>
                  insert(block.id, additions, replace)
                }
                remove={() => remove(block.id)}
                move={(direction) => {
                  const target = draft.blocks[index + direction];
                  if (target) reorder(block.id, target.id);
                }}
                dragging={draggingId === block.id}
                dropSide={
                  dropTarget?.id === block.id ? dropTarget.side : undefined
                }
                startDrag={() => {
                  dragSource.current = block.id;
                  setDraggingId(block.id);
                  setDropTarget(null);
                }}
                markDrop={(side) => {
                  if (dragSource.current === block.id) {
                    setDropTarget(null);
                    return;
                  }
                  setDropTarget((current) =>
                    current?.id === block.id && current.side === side
                      ? current
                      : { id: block.id, side },
                  );
                }}
                clearDrop={(all) => {
                  if (all) {
                    dragSource.current = null;
                    setDraggingId(null);
                  }
                  setDropTarget((current) =>
                    all || current?.id === block.id ? null : current,
                  );
                }}
                drop={(source, side) => reorder(source, block.id, side)}
                select={() => setActive(block.id)}
                rememberSelection={(field) => {
                  const next = selectionOf(block.id, field);
                  rememberedSelection.current = next;
                  setSelectionState(next);
                }}
                notice={(message, intent = "info") => toast[intent](message)}
              />
            ))}
            <button
              className={styles.addAtEnd}
              disabled={readOnly}
              aria-haspopup="listbox"
              onClick={(event) =>
                openBlockPicker(event.currentTarget, "insert", null)
              }
            >
              + Add block
            </button>
          </div>
        </main>
      </div>
      <footer className={styles.statusBar}>
        <Lock size={14} />
        <span>
          {saving.postStatus === "published"
            ? "Published"
            : saving.readOnly
              ? "Archived"
              : "Private draft"}
        </span>
        <span>
          {words} {words === 1 ? "word" : "words"}
        </span>
        <button
          aria-label="Keyboard shortcuts"
          onClick={() => help.current?.showModal()}
        >
          <Keyboard size={15} /> Shortcuts
        </button>
      </footer>
      <dialog
        className={`${styles.dialog} ${styles.shortcutsDialog}`}
        ref={help}
        aria-labelledby="shortcuts-title"
        onClick={(event) => {
          if (event.target === event.currentTarget) help.current?.close();
        }}
      >
        <div className={styles.shortcutsHeader}>
          <div className={styles.shortcutsTitleGroup}>
            <span className={styles.shortcutsBadge} aria-hidden="true">
              <Keyboard size={18} />
            </span>
            <h2 id="shortcuts-title">Keyboard shortcuts</h2>
          </div>
          <form method="dialog">
            <button
              type="submit"
              className={styles.shortcutsClose}
              aria-label="Close"
            >
              <X size={16} />
            </button>
          </form>
        </div>
        <ul className={styles.shortcutsList}>
          <li>
            <span className={styles.shortcutLabel}>
              <CornerDownLeft size={15} aria-hidden="true" />
              Add a block
            </span>
            <span className={styles.shortcutKeys}>
              <kbd>Ctrl</kbd> / <kbd>⌘</kbd> + <kbd>Enter</kbd>
            </span>
          </li>
          <li>
            <span className={styles.shortcutLabel}>
              <Slash size={15} aria-hidden="true" />
              Block picker
            </span>
            <span className={styles.shortcutKeys}>
              <kbd>/</kbd> in empty Text block
            </span>
          </li>
          <li>
            <span className={styles.shortcutLabel}>
              <ArrowUpDown size={15} aria-hidden="true" />
              Move a block
            </span>
            <span className={styles.shortcutKeys}>
              <kbd>Alt</kbd> + <kbd>↑</kbd> / <kbd>↓</kbd>
            </span>
          </li>
          <li>
            <span className={styles.shortcutLabel}>
              <Undo2 size={15} aria-hidden="true" />
              Undo / redo
            </span>
            <span className={styles.shortcutKeys}>
              <kbd>Ctrl</kbd> / <kbd>⌘</kbd> + <kbd>Z</kbd> / <kbd>Shift</kbd>+
              <kbd>Z</kbd>
            </span>
          </li>
          <li>
            <span className={styles.shortcutLabel}>
              <Bold size={15} aria-hidden="true" />
              Bold / italic / underline / link
            </span>
            <span className={styles.shortcutKeys}>
              <kbd>Ctrl</kbd> / <kbd>⌘</kbd> + <kbd>B</kbd> <kbd>I</kbd>{" "}
              <kbd>U</kbd> <kbd>E</kbd> <kbd>K</kbd>
            </span>
          </li>
          <li>
            <span className={styles.shortcutLabel}>
              <Sparkles size={15} aria-hidden="true" />
              Quick formatting
            </span>
            <span className={styles.shortcutKeys}>
              <kbd>Shift</kbd> + <kbd>F10</kbd> on selection
            </span>
          </li>
        </ul>
      </dialog>
    </div>
  );
}
