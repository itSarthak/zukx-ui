"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Driver } from "driver.js";
import { MotionConfig } from "framer-motion";
import {
  Compass,
  FileText,
  HelpCircle,
  LayoutGrid,
  Link2,
  Plus,
  Settings,
} from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { toast } from "sonner";
import { trackEvent } from "@/shared/analytics/ga";
import { Spinner } from "@/shared/ui/loading/LoadingPrimitives";
import type { AuthorProfile } from "@/features/onboarding/profile";
import { wallPath } from "@/features/reader/reader-links";
import { SettingsDialog } from "@/features/settings/SettingsDialog";
import { FeaturesBentoModal } from "@/shared/ui/FeaturesBentoModal";
import {
  ensureProductTourPending,
  isProductTourPending,
  markProductTourCompleted,
  startDashboardTour,
} from "@/shared/ui/product-tour";
import {
  setWorkspaceAppearance,
  useWorkspaceAppearance,
} from "@/shared/workspace-appearance";
import { playDeleteSound, prepareAudio } from "@/shared/sound";
import { DeletePostDialog } from "./DeletePostDialog";
import { FeaturedPositionDialog } from "./FeaturedPositionDialog";
import { PostRow, type RowAction } from "./PostRow";
import { SplitButton } from "./SplitButton";
import { MobileFabMenu } from "./MobileFabMenu";
import { WallPreview } from "./WallPreview";
import {
  changePostStatus,
  createPost,
  listPosts,
  type FeaturedPositionResult,
} from "./post-client";
import type { PostSummary } from "./posts";
import styles from "./posts.module.css";

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false)
  );
}

function transitionList(apply: () => void) {
  const doc = document as Document & {
    startViewTransition?: (callback: () => void) => unknown;
  };
  if (
    typeof doc.startViewTransition === "function" &&
    !prefersReducedMotion()
  ) {
    try {
      doc.startViewTransition(apply);
      return;
    } catch {
      // Fall back to direct state update when view transitions are unavailable.
    }
  }
  apply();
}

export function PostsDashboard({
  posts,
  handle,
  next,
  profile,
  startTour = false,
  onOpen = (path) => window.location.assign(path),
}: {
  posts: PostSummary[];
  handle: string;
  next?: string | null;
  profile?: AuthorProfile;
  startTour?: boolean;
  onOpen?: (path: string) => void;
}) {
  const [items, setItems] = useState(posts);
  const [nextCursor, setNextCursor] = useState(next ?? null);
  const [prevProps, setPrevProps] = useState({ posts, next });
  if (prevProps.posts !== posts || prevProps.next !== next) {
    setPrevProps({ posts, next });
    setItems(posts);
    setNextCursor(next ?? null);
  }

  const [dialog, setDialog] = useState<"settings" | "wall" | "features" | null>(
    null,
  );
  const [featureTarget, setFeatureTarget] = useState<PostSummary | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PostSummary | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [account, setAccount] = useState(profile);
  const { theme, palette } = useWorkspaceAppearance();
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [manualWallLink, setManualWallLink] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const pending = useRef<string | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const createButtonRef = useRef<HTMLButtonElement>(null);
  const helpContainerRef = useRef<HTMLDivElement>(null);
  const tourRef = useRef<Driver | null>(null);
  const autoTourStarted = useRef(false);

  const runProductTour = useCallback(() => {
    tourRef.current?.destroy();
    tourRef.current = startDashboardTour({
      onComplete: () => {
        markProductTourCompleted(handle, "dashboard");
        tourRef.current = null;
      },
    });
  }, [handle]);

  useEffect(() => {
    if (!helpOpen) return;
    function onOutside(event: PointerEvent) {
      if (!helpContainerRef.current?.contains(event.target as Node)) {
        setHelpOpen(false);
      }
    }
    function onEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setHelpOpen(false);
    }
    document.addEventListener("pointerdown", onOutside);
    window.addEventListener("keydown", onEscape);
    return () => {
      document.removeEventListener("pointerdown", onOutside);
      window.removeEventListener("keydown", onEscape);
    };
  }, [helpOpen]);

  useEffect(() => {
    if (autoTourStarted.current) return;
    if (!startTour && !isProductTourPending(handle, "dashboard")) return;
    let disposed = false;
    const frame = requestAnimationFrame(() => {
      if (disposed || autoTourStarted.current) return;
      autoTourStarted.current = true;
      if (startTour) {
        ensureProductTourPending(handle, "canvas");
      }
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
  }, [handle, runProductTour, startTour]);

  async function refreshFromServer() {
    try {
      const page = await listPosts();
      setItems(page.posts);
      setNextCursor(page.cursor);
    } catch {
      // Preserve current items if background refresh fails.
    }
  }

  async function create() {
    setCreating(true);
    setError("");
    try {
      pending.current ??= crypto.randomUUID();
      const { id } = await createPost(pending.current);
      pending.current = null;
      trackEvent("draft_created", { entry_point: "dashboard" });
      onOpen("/posts/" + id);
    } catch {
      setError("We couldn’t create your draft. Try again.");
      setCreating(false);
    }
  }

  async function copyWallLink() {
    const url = new URL(wallPath(handle), window.location.origin).href;
    setManualWallLink(null);
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Wall link copied.");
    } catch {
      setManualWallLink(url);
      toast.warning("Clipboard unavailable. Copy the wall link below.");
    }
  }

  function focusAfterDelete(deletedIndex: number, remainingIds: string[]) {
    requestAnimationFrame(() => {
      const targetId =
        remainingIds[deletedIndex] ?? remainingIds[deletedIndex - 1];
      if (targetId) {
        const link = listRef.current?.querySelector<HTMLAnchorElement>(
          `li[data-post-id="${targetId}"] a`,
        );
        if (link) {
          link.focus({ preventScroll: true });
          return;
        }
      }
      createButtonRef.current?.focus({ preventScroll: true });
    });
  }

  async function confirmDelete(target: PostSummary): Promise<boolean> {
    const readyAudio = prepareAudio();
    setError("");
    setBusyId(target.id);
    try {
      await changePostStatus(target.id, target.revision, "delete");
      trackEvent("post_lifecycle_changed", {
        action: "delete",
        source: "dashboard",
      });
      setDeleteTarget(null);
      playDeleteSound(readyAudio);
      toast.success("Post deleted.");
      const finishRemoval = () => {
        const index = items.findIndex((item) => item.id === target.id);
        const remaining = items.filter((item) => item.id !== target.id);
        transitionList(() => {
          setItems(remaining);
          setDeletingId(null);
        });
        focusAfterDelete(
          index < 0 ? 0 : index,
          remaining.map((item) => item.id),
        );
      };
      if (prefersReducedMotion()) {
        finishRemoval();
      } else {
        setDeletingId(target.id);
        setTimeout(finishRemoval, 280);
      }
      return true;
    } catch (failure) {
      setDeleteTarget(null);
      setError(
        failure instanceof Error
          ? failure.message
          : "The post couldn’t be deleted. Try again.",
      );
      return false;
    } finally {
      setBusyId(null);
    }
  }

  async function runRowAction(post: PostSummary, action: RowAction) {
    if (action === "feature") {
      setFeatureTarget(post);
      return;
    }
    if (
      action === "unpublish" ||
      action === "archive" ||
      action === "restore"
    ) {
      setBusyId(post.id);
      setError("");
      try {
        const updated = await changePostStatus(post.id, post.revision, action);
        if (updated) {
          trackEvent("post_lifecycle_changed", {
            action,
            source: "dashboard",
          });
          transitionList(() => {
            setItems((current) =>
              current.map((item) =>
                item.id === post.id
                  ? {
                      ...item,
                      status: updated.status ?? item.status,
                      revision: updated.revision,
                      featuredPosition: updated.featuredPosition ?? null,
                      updatedAt: new Date().toISOString(),
                    }
                  : item,
              ),
            );
          });
          toast.success(
            action === "unpublish"
              ? "Post unpublished."
              : action === "archive"
                ? "Post archived."
                : "Post restored to draft.",
          );
        }
      } catch (failure) {
        setError(
          failure instanceof Error
            ? failure.message
            : "The post status could not be changed. Try again.",
        );
        await refreshFromServer();
      } finally {
        setBusyId(null);
      }
    }
  }

  function applyFeaturedResult(result: FeaturedPositionResult) {
    const byId = new Map(result.affected.map((entry) => [entry.id, entry]));
    transitionList(() => {
      setItems((current) =>
        current.map((item) => {
          const changed = byId.get(item.id);
          return changed
            ? {
                ...item,
                featuredPosition: changed.featuredPosition,
                revision: changed.revision,
              }
            : item;
        }),
      );
    });
    setFeatureTarget(null);
    if (result.featuredPosition === null) {
      toast.info("Removed from featured.");
    } else {
      toast.success(`Featured at position ${result.featuredPosition}.`);
    }
  }

  return (
    <MotionConfig reducedMotion="user">
      <div
        className={styles.surface}
        data-zukx-surface="workspace"
        data-theme={theme}
        data-palette={palette}
      >
        <a className={styles.skipLink} href="#posts-heading">
          Skip to posts
        </a>
        <header className={styles.chrome}>
          <div className={styles.bar}>
            <div className={styles.identity}>
              <Link href="/" aria-label="ZUKX posts">
                <Image
                  unoptimized
                  src="/prototype/images/zukx-inkpot.svg"
                  alt=""
                  width={29}
                  height={29}
                />
              </Link>
              <span className={styles.divider} aria-hidden="true" />
              <button
                type="button"
                className={styles.handleButton}
                data-tour="dashboard-handle"
                title="Copy wall link"
                aria-label={`Copy wall link (@${handle})`}
                onClick={() => void copyWallLink()}
              >
                <span>@{handle}</span>
                <Link2 size={14} aria-hidden="true" />
              </button>
            </div>
            <nav aria-label="Workspace actions" className={styles.actions}>
              <SplitButton
                primaryRef={createButtonRef}
                creating={creating}
                handle={handle}
                theme={theme}
                onCreate={() => void create()}
                onCopyWallLink={() => void copyWallLink()}
                onPreviewWall={() => setDialog("wall")}
              />
              <button
                type="button"
                className={styles.settingsButton}
                data-tour="dashboard-settings"
                aria-label="Settings"
                title="Settings"
                onClick={() => setDialog("settings")}
              >
                <Settings size={17} aria-hidden="true" />
              </button>
              <div ref={helpContainerRef} className={styles.helpContainer}>
                <button
                  type="button"
                  className={styles.settingsButton}
                  data-tour="dashboard-help"
                  aria-label="Help"
                  title="Help"
                  aria-haspopup="menu"
                  aria-expanded={helpOpen}
                  onClick={() => setHelpOpen((open) => !open)}
                >
                  <HelpCircle size={17} aria-hidden="true" />
                </button>
                {helpOpen && (
                  <div
                    role="menu"
                    aria-label="Help"
                    className={styles.helpMenu}
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setHelpOpen(false);
                        runProductTour();
                      }}
                    >
                      <Compass size={15} aria-hidden="true" />
                      <span>Product tour</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setHelpOpen(false);
                        setDialog("features");
                      }}
                    >
                      <LayoutGrid size={15} aria-hidden="true" />
                      <span>Features</span>
                    </button>
                  </div>
                )}
              </div>
            </nav>
          </div>
        </header>
        <main className={styles.main}>
          <section className={styles.sheet} aria-labelledby="posts-heading">
            <div className={styles.heading}>
              <h1 id="posts-heading" tabIndex={-1}>
                Posts
              </h1>
              <span>
                {items.length} {items.length === 1 ? "post" : "posts"}
              </span>
            </div>
            {error && (
              <p role="alert" className={styles.bannerAlert}>
                {error}
              </p>
            )}
            {manualWallLink && (
              <label className={styles.manualLink}>
                Wall link
                <input
                  readOnly
                  value={manualWallLink}
                  onFocus={(event) => event.currentTarget.select()}
                  ref={(input) => {
                    input?.focus();
                  }}
                />
              </label>
            )}
            {items.length ? (
              <>
                <div className={styles.labels} aria-hidden="true">
                  <span>Title</span>
                  <span>Status</span>
                  <span></span>
                </div>
                <ul
                  ref={listRef}
                  aria-label="Your posts"
                  className={styles.list}
                >
                  {items.map((post) => (
                    <PostRow
                      key={post.id}
                      post={post}
                      menuOpen={openMenuId === post.id}
                      deleting={deletingId === post.id}
                      busy={busyId === post.id}
                      onToggleMenu={() =>
                        setOpenMenuId((current) =>
                          current === post.id ? null : post.id,
                        )
                      }
                      onCloseMenu={() => setOpenMenuId(null)}
                      onAction={(action) => void runRowAction(post, action)}
                      onDelete={() => setDeleteTarget(post)}
                      onOpen={onOpen}
                    />
                  ))}
                </ul>
              </>
            ) : (
              <section className={styles.empty}>
                <FileText aria-hidden="true" />
                <h2>No posts yet</h2>
                <p>Create a blog to start your first draft.</p>
                <button
                  type="button"
                  className={styles.primary}
                  data-zukx-shimmer=""
                  aria-label="Create your first blog"
                  onClick={create}
                  disabled={creating}
                  aria-busy={creating || undefined}
                >
                  {creating ? (
                    <>
                      <Spinner size={15} /> Creating…
                    </>
                  ) : (
                    <>
                      <Plus size={17} /> Create blog
                    </>
                  )}
                </button>
              </section>
            )}
            {nextCursor && (
              <Link href={"/?" + new URLSearchParams({ cursor: nextCursor })}>
                Next page
              </Link>
            )}
          </section>
        </main>
        <MobileFabMenu
          creating={creating}
          handle={handle}
          onCreate={() => void create()}
          onPreviewWall={() => setDialog("wall")}
          onCopyWallLink={() => void copyWallLink()}
        />
        {dialog === "settings" && (
          <SettingsDialog
            profile={account ?? { handle }}
            theme={theme}
            palette={palette}
            onTheme={(value) => setWorkspaceAppearance("theme", value)}
            onPalette={(value) => setWorkspaceAppearance("palette", value)}
            onChange={setAccount}
            onClose={() => setDialog(null)}
          />
        )}
        {dialog === "wall" && (
          <WallPreview theme={theme} onClose={() => setDialog(null)} />
        )}
        {dialog === "features" && (
          <FeaturesBentoModal
            theme={theme}
            palette={palette}
            onClose={() => setDialog(null)}
            onStartTour={runProductTour}
          />
        )}
        {featureTarget && (
          <FeaturedPositionDialog
            post={featureTarget}
            posts={items}
            theme={theme}
            onSaved={applyFeaturedResult}
            onConflict={refreshFromServer}
            onClose={() => setFeatureTarget(null)}
          />
        )}
        {deleteTarget && (
          <DeletePostDialog
            post={deleteTarget}
            theme={theme}
            onConfirm={() => confirmDelete(deleteTarget)}
            onCancel={() => setDeleteTarget(null)}
          />
        )}
      </div>
    </MotionConfig>
  );
}
