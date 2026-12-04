"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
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
        if (saver.state.status !== "failed") void saver.refresh();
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
    let lastNotifiedAttempt = 0;
    let lastNotifiedExhausted = false;
    let lastValidationError: string | null = null;
    const notifyFailure = saver.subscribe(() => {
      const {
        status,
        retryAttempt = 0,
        retryExhausted = false,
        validationError = null,
      } = saver.state;
      if (validationError && validationError !== lastValidationError) {
        lastValidationError = validationError;
        toast.dismiss("draft-save-error");
        toast.warning(validationError, { id: "draft-save-validation" });
      } else if (!validationError && lastValidationError) {
        lastValidationError = null;
        toast.dismiss("draft-save-validation");
      }
      if (status === "saved") {
        lastNotifiedAttempt = 0;
        lastNotifiedExhausted = false;
        toast.dismiss("draft-save-error");
        return;
      }
      if (status === "failed") {
        if (retryExhausted && !lastNotifiedExhausted) {
          lastNotifiedExhausted = true;
          toast.error(
            "Something went wrong saving your draft after 4 attempts. Click Retry to try again.",
            { id: "draft-save-error" },
          );
        } else if (
          !retryExhausted &&
          retryAttempt === 1 &&
          lastNotifiedAttempt === 0
        ) {
          lastNotifiedAttempt = 1;
          toast.error("Something went wrong saving your draft. Retrying…", {
            id: "draft-save-error",
          });
        }
      }
    });
    const interval = setInterval(refresh, 15_000);
    window.addEventListener("focus", refresh);
    window.addEventListener("online", online);
    window.addEventListener("beforeunload", unload);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(interval);
      unsubscribe();
      sync();
      notifyFailure();
      saver.dispose();
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", online);
      window.removeEventListener("beforeunload", unload);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [post.id, saver, store]);

  return { saver, state };
}
