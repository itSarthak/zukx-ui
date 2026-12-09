"use client";

import { useEffect, useState } from "react";
import { LIVE_TOASTS_EVENT, useAuthorToasts } from "../state/useAuthorToasts";
import type { NotificationLiveStore } from "../state/notification-live-store";

/**
 * Mounted once in the workspace. It renders nothing: the workspace never shows a Bell, only
 * opt-in toasts. The setting comes from the author's profile and follows the Settings toggle.
 */
export function AuthorToasts({
  initialEnabled,
  store,
}: {
  initialEnabled?: boolean;
  store?: NotificationLiveStore;
}) {
  const [enabled, setEnabled] = useState(initialEnabled ?? false);

  useEffect(() => {
    if (initialEnabled !== undefined) return;
    const controller = new AbortController();
    fetch("/api/me", { cache: "no-store", signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((profile: { liveActivityToasts?: boolean } | null) =>
        setEnabled(profile?.liveActivityToasts === true),
      )
      .catch(() => {});
    return () => controller.abort();
  }, [initialEnabled]);

  useEffect(() => {
    const onChange = (event: Event) =>
      setEnabled((event as CustomEvent<boolean>).detail === true);
    window.addEventListener(LIVE_TOASTS_EVENT, onChange);
    return () => window.removeEventListener(LIVE_TOASTS_EVENT, onChange);
  }, []);

  useAuthorToasts(enabled, store);
  return null;
}
