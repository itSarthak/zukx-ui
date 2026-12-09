"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { engagementApi } from "../api/client";
import { notificationSummary } from "../notification-text";
import { createCalmToaster } from "./calm-toaster";
import {
  createBrowserLiveStore,
  type NotificationLiveStore,
} from "./notification-live-store";

const FRESH_MS = 60_000;

/** Window event the Settings toggle fires so the workspace reacts without a reload. */
export const LIVE_TOASTS_EVENT = "zukx:live-toasts";

async function articleTitle(postId: string): Promise<string | null> {
  try {
    const response = await fetch(
      `/api/me/posts/${encodeURIComponent(postId)}/publication`,
      { cache: "no-store" },
    );
    if (!response.ok) return null;
    const body = (await response.json()) as { title?: string };
    return body.title?.trim() || null;
  } catch {
    return null;
  }
}

/**
 * Opt-in, live-only toasts for an author who is writing. Comments, replies and comment likes
 * arrive as inbox signals and are looked up read-only (nothing is marked read); article likes
 * arrive as their own signal. Toasts are never replayed: anything already in the inbox when listening starts, or
 * older than a minute, is ignored, and a reconnect refreshes the badge but never toasts. A calm
 * toaster in front of `toast` merges bursts, waits while the author types and caps toasts per
 * minute, so someone writing is never interrupted repeatedly (the badge stays exact).
 */
export function useAuthorToasts(
  enabled: boolean,
  provided?: NotificationLiveStore,
) {
  useEffect(() => {
    if (!enabled) return;
    const live = provided ?? createBrowserLiveStore();
    const seen = new Set<string>();
    let active = true;
    const calm = createCalmToaster({
      show: (message) => void toast(message, { duration: 4000 }),
    });
    const onKey = () => calm.typing();
    document.addEventListener("keydown", onKey, true);

    const baseline = engagementApi
      .notifications({ unread: true })
      .then((page) => page.items.forEach((item) => seen.add(item.id)))
      .catch(() => {});

    const stopListening = live.onEvent(async (event) => {
      await baseline;
      if (!active) return;

      if (event.event === "activity_like") {
        const postId = String(event.payload.postId ?? "");
        if (!postId) return;
        // The worker groups likes on one article into a single signal that carries a count.
        const likes = Math.min(
          999,
          Math.max(1, Math.trunc(Number(event.payload.count)) || 1),
        );
        const title = await articleTitle(postId);
        if (!active) return;
        const subject = title ? `“${title}”` : "your article";
        calm.push(
          likes === 1
            ? `Someone liked ${subject}`
            : `${likes} people liked ${subject}`,
          likes,
        );
        return;
      }

      const id = String(event.payload.notificationId ?? "");
      if (!id || seen.has(id)) return;
      seen.add(id);
      try {
        const page = await engagementApi.notifications({ unread: true });
        const item = page.items.find((entry) => entry.id === id);
        if (!active || !item || !item.available) return;
        if (Date.now() - Date.parse(item.createdAt) > FRESH_MS) return;
        // An article like already toasts through its own `activity_like` signal.
        if (item.kind === "post_like") return;
        calm.push(notificationSummary(item));
      } catch {
        // A missed toast is fine: the inbox is the record.
      }
    });

    live.start();
    return () => {
      active = false;
      calm.stop();
      document.removeEventListener("keydown", onKey, true);
      stopListening();
      live.stop();
    };
  }, [enabled, provided]);
}
