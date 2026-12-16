"use client";

import { useEffect } from "react";
import { readershipApi } from "./api";
import { maxActiveSeconds, readDepth } from "./tracking";

const pendingViews = new Map<string, Promise<string | null>>();
const memory = new Map<string, string>();

function sessionValue(key: string): string | null {
  try {
    return sessionStorage.getItem(key) ?? memory.get(key) ?? null;
  } catch {
    return memory.get(key) ?? null;
  }
}

function setSessionValue(key: string, value: string) {
  try {
    sessionStorage.setItem(key, value);
    memory.delete(key);
  } catch {
    memory.set(key, value);
  }
}

/** Per-tab keys for one article. Everything here lives only as long as the tab. */
function keys(postId: string) {
  return {
    viewed: `zukx:viewed:${postId}`,
    start: `zukx:read-start:${postId}`,
    progress: `zukx:read-progress:${postId}`,
    claimed: `zukx:read-claimed:${postId}`,
  };
}

type Progress = { seconds: number; deepest: number };

/** Progress saved by an earlier mount in this tab, so a reload does not start from zero. */
function savedProgress(key: string): Progress {
  try {
    const value = JSON.parse(sessionValue(key) || "null");
    const seconds = Number(value?.seconds);
    const deepest = Number(value?.deepest);
    return {
      seconds: Number.isFinite(seconds)
        ? Math.min(maxActiveSeconds, Math.max(0, seconds))
        : 0,
      deepest: Number.isFinite(deepest)
        ? Math.min(100, Math.max(0, deepest))
        : 0,
    };
  } catch {
    return { seconds: 0, deepest: 0 };
  }
}

function loadStart(postId: string): Promise<string | null> {
  const key = keys(postId);
  const pending = pendingViews.get(postId);
  if (pending) return pending;
  if (sessionValue(key.viewed)) return Promise.resolve(sessionValue(key.start));

  setSessionValue(key.viewed, "1");
  const view = readershipApi
    .view(postId)
    .then((result) => {
      if (!result.track) return null;
      setSessionValue(key.start, result.start);
      return result.start;
    })
    .catch(() => {
      // A failed view is not an answer: a reload of this tab should try again.
      setSessionValue(key.viewed, "");
      return null;
    })
    .finally(() => pendingViews.delete(postId));
  pendingViews.set(postId, view);
  return view;
}

/** Forgets the view and its token, so the next mount or renewal sends a new view. */
function forgetView(postId: string) {
  const key = keys(postId);
  setSessionValue(key.viewed, "");
  setSessionValue(key.start, "");
  setSessionValue(key.progress, "");
}

export function ReadTracker({
  postId,
  thresholdSeconds,
}: {
  postId: string;
  thresholdSeconds: number;
}) {
  useEffect(() => {
    const key = keys(postId);
    if (navigator.webdriver || sessionValue(key.claimed)) return;

    const page = document as Document & { prerendering?: boolean };
    const threshold = Math.max(10, thresholdSeconds);
    const saved = savedProgress(key.progress);
    let closed = false;
    let renewed = false;
    let timer = 0;
    let frame = 0;
    let deepest = saved.deepest;
    let activeMs = saved.seconds * 1000;
    let visibleSince: number | null = null;

    function stop() {
      window.clearInterval(timer);
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      page.removeEventListener("visibilitychange", onVisibility);
    }

    let start: string;
    function check() {
      if (page.visibilityState !== "visible") return;
      const box = page
        .querySelector("[data-read-target]")
        ?.getBoundingClientRect();
      if (box)
        deepest = Math.max(
          deepest,
          readDepth(box.top, box.height, window.innerHeight),
        );
      const visibleMs =
        visibleSince === null ? 0 : performance.now() - visibleSince;
      const seconds = Math.min(
        maxActiveSeconds,
        Math.floor((activeMs + visibleMs) / 1000),
      );
      setSessionValue(key.progress, JSON.stringify({ seconds, deepest }));
      if (seconds === maxActiveSeconds) window.clearInterval(timer);
      if (deepest < 75 || seconds < threshold) return;

      stop();
      if (sessionValue(key.claimed)) return;
      setSessionValue(key.claimed, "1");
      void readershipApi
        .read(postId, { scrollPercent: deepest, activeSeconds: seconds, start })
        .catch(() => "retry" as const)
        .then((outcome) => {
          if (outcome === "done") return;
          setSessionValue(key.claimed, "");
          // A refused or expired token: get a new one and count again from zero, since the
          // server only accepts time that passed after the new token was issued. Once per mount.
          if (outcome === "renew" && !renewed && !closed) {
            renewed = true;
            forgetView(postId);
            activeMs = 0;
            visibleSince = null;
            begin();
          }
        });
    }

    function onScroll() {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        check();
      });
    }

    function onVisibility() {
      const now = performance.now();
      if (visibleSince !== null) activeMs += now - visibleSince;
      visibleSince = page.visibilityState === "visible" ? now : null;
      check();
    }

    function begin() {
      void loadStart(postId).then((token) => {
        if (closed || !token) return;
        start = token;
        timer = window.setInterval(check, 1000);
        window.addEventListener("scroll", onScroll, { passive: true });
        page.addEventListener("visibilitychange", onVisibility);
        onVisibility();
      });
    }

    if (page.prerendering) {
      page.addEventListener("prerenderingchange", begin, { once: true });
    } else {
      begin();
    }
    return () => {
      closed = true;
      stop();
      page.removeEventListener("prerenderingchange", begin);
    };
  }, [postId, thresholdSeconds]);

  return null;
}
