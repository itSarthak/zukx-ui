"use client";

import { useEffect } from "react";
import { readershipApi } from "./api";
import {
  backOffAfterSeconds,
  firstPingSeconds,
  maxActiveSeconds,
  maxPingSeconds,
  pingEverySeconds,
  readDepth,
  slowPingEverySeconds,
} from "./tracking";

/**
 * Counts the visit and reports how much of the article is read. Renders nothing.
 *
 * Active time only runs while the tab is visible (Page Visibility API), so a reader with the
 * window open beside another one still counts, and a hidden or backgrounded tab does not. Scroll
 * depth is measured on the element marked `data-read-target`.
 *
 * To keep load low it sends little: one ping after the first 10 seconds of reading, then one every
 * 30 seconds (every 60 once the page has been read for 5 minutes), plus a last one when the reader
 * leaves or hides the tab. As soon as the server says the article counts as read, it stops sending
 * altogether.
 */
export function ReadTracker({ postId }: { postId: string }) {
  useEffect(() => {
    const viewedKey = `zukx:viewed:${postId}`;
    try {
      if (!sessionStorage.getItem(viewedKey)) {
        sessionStorage.setItem(viewedKey, "1");
        readershipApi.view(postId).catch(() => undefined);
      }
    } catch {
      readershipApi.view(postId).catch(() => undefined);
    }

    let maxScroll = 0;
    let sentScroll = 0;
    let pending = 0;
    let total = 0;
    let pings = 0;
    let done = false;
    let closed = false;
    let tick = 0;

    const target = () => document.querySelector("[data-read-target]");
    const measure = () => {
      const element = target();
      if (!element) return;
      const box = element.getBoundingClientRect();
      maxScroll = Math.max(
        maxScroll,
        readDepth(box.top, box.height, window.innerHeight),
      );
    };

    const stop = () => {
      done = true;
      window.clearInterval(tick);
    };

    const flush = (beacon = false) => {
      if (done) return;
      measure();
      if (pending === 0 && maxScroll === sentScroll) return;
      const activeSeconds = Math.min(pending, maxPingSeconds);
      pending -= activeSeconds;
      sentScroll = maxScroll;
      pings += 1;
      readershipApi
        .progress(postId, { scrollPercent: maxScroll, activeSeconds }, beacon)
        .then((result) => {
          // The article now counts as read for this visitor: nothing more to report.
          if (!closed && result?.read) stop();
        })
        .catch(() => undefined);
    };

    let sinceFlush = 0;
    tick = window.setInterval(() => {
      measure();
      if (document.visibilityState !== "visible" || total >= maxActiveSeconds)
        return;
      pending += 1;
      total += 1;
      sinceFlush += 1;
      const due =
        pings === 0
          ? firstPingSeconds
          : total < backOffAfterSeconds
            ? pingEverySeconds
            : slowPingEverySeconds;
      if (sinceFlush >= due || pending >= maxPingSeconds) {
        sinceFlush = 0;
        flush();
      }
    }, 1000);

    const onHide = () => {
      if (document.visibilityState === "hidden") flush(true);
    };
    const onLeave = () => flush(true);
    // Measuring forces a layout read, so do it at most once per frame while scrolling.
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        measure();
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onLeave);
    return () => {
      closed = true;
      window.clearInterval(tick);
      window.removeEventListener("scroll", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onLeave);
      flush(true);
    };
  }, [postId]);

  return null;
}
