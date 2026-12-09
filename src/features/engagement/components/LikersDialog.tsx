"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Heart, X } from "lucide-react";
import { engagementApi, type Liker, type LikerPage } from "../api/client";
import { relativeTime } from "../comment-time";
import {
  ColdStartHint,
  Skeleton,
  Spinner,
} from "@/shared/ui/loading/LoadingPrimitives";
import { ProfileAvatar } from "./ProfileAvatar";
import styles from "./LikersDialog.module.css";

type Status = "loading" | "ready" | "error";

/** Placeholder rows shaped like real ones, so the list does not jump when it arrives. */
function LikersSkeleton() {
  return (
    <div role="status" aria-label="Loading who liked this">
      <ul className={styles.items} aria-hidden="true">
        {[0, 1, 2, 3, 4].map((row) => (
          <li key={row} className={styles.row}>
            <Skeleton width={36} height={36} radius="50%" />
            <Skeleton
              width={`${46 - (row % 3) * 8}%`}
              height={13}
              style={{ flex: 1, maxWidth: "none" }}
            />
            <Skeleton width={34} height={11} />
          </li>
        ))}
      </ul>
      <ColdStartHint active />
    </div>
  );
}

/**
 * "Liked by": the people who liked the author's own article, newest first. Authors cannot like
 * their own article, so this is what the heart shows them instead. More people load by
 * themselves as the list is scrolled to the bottom.
 */
export function LikersDialog({
  postId,
  onClose,
  onTotal,
}: {
  postId: string;
  onClose: () => void;
  /** Reports the up-to-date number of likes so the heart beneath the article can follow it. */
  onTotal?: (total: number) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const [status, setStatus] = useState<Status>("loading");
  const [likers, setLikers] = useState<Liker[]>([]);
  const [total, setTotal] = useState(0);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const element = dialog.current;
    if (element?.showModal) element.showModal();
    else element?.setAttribute("open", "");
    return () => {
      if (element?.open) element.close?.();
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    engagementApi
      .likers(postId, {}, controller.signal)
      .then((page: LikerPage) => {
        setLikers(page.items);
        setTotal(page.total);
        setCursor(page.nextCursor);
        setStatus("ready");
        onTotal?.(page.total);
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus("error");
      });
    return () => controller.abort();
  }, [postId, reload, onTotal]);

  const loadMore = useCallback(async () => {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    setMoreFailed(false);
    try {
      const page = await engagementApi.likers(postId, { cursor });
      setLikers((current) => [...current, ...page.items]);
      setCursor(page.nextCursor);
    } catch {
      setMoreFailed(true);
    } finally {
      setLoadingMore(false);
    }
  }, [cursor, loadingMore, postId]);

  const autoLoad = typeof IntersectionObserver !== "undefined";
  useEffect(() => {
    const target = sentinel.current;
    if (!autoLoad || !target || !cursor || loadingMore || moreFailed) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void loadMore();
      },
      { root: list.current, rootMargin: "0px 0px 64px 0px" },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [autoLoad, cursor, loadingMore, moreFailed, loadMore]);

  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <header className={styles.header}>
        <Heart size={16} aria-hidden="true" className={styles.headerIcon} />
        <h2 id={titleId} className={styles.title}>
          Liked by
          {status === "ready" ? (
            ` · ${total}`
          ) : status === "loading" ? (
            <Skeleton
              width={20}
              height={12}
              style={{
                display: "inline-block",
                marginInlineStart: 8,
                verticalAlign: "middle",
              }}
            />
          ) : null}
        </h2>
        <button
          type="button"
          className={styles.close}
          aria-label="Close"
          onClick={onClose}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </header>
      <div ref={list} className={styles.list}>
        {status === "loading" && <LikersSkeleton />}
        {status === "error" && (
          <div className={styles.empty}>
            <p role="alert">We couldn&apos;t load the people who liked this.</p>
            <button
              type="button"
              className={styles.link}
              onClick={() => {
                setStatus("loading");
                setReload((value) => value + 1);
              }}
            >
              Try again
            </button>
          </div>
        )}
        {status === "ready" && likers.length === 0 && (
          <p className={styles.empty}>
            No likes yet. Readers who like this article will show up here.
          </p>
        )}
        {status === "ready" && likers.length > 0 && (
          <ul className={styles.items}>
            {likers.map((liker, index) => (
              <li key={`${index}-${liker.likedAt}`} className={styles.row}>
                <ProfileAvatar
                  className={styles.avatar}
                  name={liker.displayName}
                  tone={liker.avatarTone}
                  assetId={liker.avatarAssetId}
                  seed={liker.avatarSeed}
                  size={36}
                />
                <span className={styles.name}>{liker.displayName}</span>
                <time className={styles.time} dateTime={liker.likedAt}>
                  {relativeTime(liker.likedAt)}
                </time>
              </li>
            ))}
          </ul>
        )}
        {status === "ready" && cursor && (
          <div ref={sentinel} className={styles.more}>
            {autoLoad && !moreFailed ? (
              <Spinner size={16} label="Loading more people" />
            ) : (
              <>
                {moreFailed && (
                  <p className={styles.alert} role="alert">
                    We couldn&apos;t load more people.
                  </p>
                )}
                <button
                  type="button"
                  className={styles.link}
                  disabled={loadingMore}
                  onClick={() => void loadMore()}
                >
                  {moreFailed ? "Try again" : "Load more"}
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </dialog>
  );
}
