"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { Post } from "@/features/posts/posts";
import type { createCanvasStore } from "../canvas-store";
import { DraftSaver, draftTransport } from "./draft-save";
import { readRecovery, recoveryKey, storeRecovery } from "./recovery";

export function useDraftSave(
  post: Post,
  store: ReturnType<typeof createCanvasStore>,
) {
  const [saver] = useState(() => new DraftSaver(post, draftTransport(post.id)));
  const state = useSyncExternalStore(
    saver.subscribe,
    saver.snapshot,
    saver.snapshot,
  );

  useEffect(() => {
    const copy = readRecovery(post.id);
    const key = recoveryKey(post.id) + ":" + crypto.randomUUID();
    let priorKey = copy?.key;
    saver.setPersistence((next) => {
      storeRecovery(key, next);
      if (priorKey) {
        storeRecovery(priorKey, null);
        priorKey = undefined;
      }
    });
    if (copy) {
      saver.offerRecovery(copy.copy);
    }
    const unsubscribe = store.subscribe((next, previous) => {
      if (next.draft !== previous.draft && next.draft !== saver.state.draft)
        saver.edit(next.draft);
    });
    const sync = saver.subscribe(() => {
      if (
        (saver.state.status === "saved" ||
          saver.state.status === "conflict" ||
          saver.state.status === "pending") &&
        !saver.matches(store.getState().draft)
      )
        store.getState().replace(saver.state.draft);
    });
    const refresh = () => {
      if (document.visibilityState === "visible") {
        if (saver.state.status === "failed") void saver.flush();
        else void saver.refresh();
      }
    };
    const online = () => {
      if (saver.state.status === "failed" || saver.state.status === "pending")
        void saver.flush();
      else void saver.refresh();
    };
    const unload = (event: BeforeUnloadEvent) => {
      if (saver.dirty) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    const interval = setInterval(refresh, 15_000);
    window.addEventListener("focus", refresh);
    window.addEventListener("online", online);
    window.addEventListener("beforeunload", unload);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(interval);
      unsubscribe();
      sync();
      saver.dispose();
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", online);
      window.removeEventListener("beforeunload", unload);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [post.id, saver, store]);

  return { saver, state };
}
