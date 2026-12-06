"use client";

import { useState } from "react";
import { trackEvent } from "@/shared/analytics/ga";
import { Spinner } from "@/shared/ui/loading/LoadingPrimitives";
import { PublicationModal } from "@/features/publishing/PublicationModal";
import {
  setFeaturedPosition,
  type FeaturedPositionResult,
} from "./post-client";
import type { PostSummary } from "./posts";
import styles from "./posts.module.css";

const slots = [1, 2, 3] as const;

export function FeaturedPositionDialog({
  post,
  posts,
  theme,
  onSaved,
  onConflict,
  onClose,
}: {
  post: PostSummary;
  posts: PostSummary[];
  theme: string;
  onSaved: (result: FeaturedPositionResult) => void;
  onConflict: () => Promise<void>;
  onClose: () => void;
}) {
  const occupants = new Map<number, PostSummary>();
  for (const item of posts) {
    if (item.featuredPosition !== null && item.status === "published") {
      occupants.set(item.featuredPosition, item);
    }
  }
  const allFull = slots.every(
    (slot) => occupants.has(slot) && occupants.get(slot)?.id !== post.id,
  );
  const firstOpen = slots.find((slot) => !occupants.has(slot)) ?? 1;
  const [selected, setSelected] = useState<number>(
    post.featuredPosition ?? firstOpen,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const occupant = occupants.get(selected);
  const replacing = occupant && occupant.id !== post.id;

  async function submit(position: number | null) {
    setBusy(true);
    setError("");
    try {
      const expectedOccupant =
        position === null
          ? null
          : occupants.get(position)?.id === post.id
            ? null
            : (occupants.get(position)?.id ?? null);
      const result = await setFeaturedPosition(
        post.id,
        post.revision,
        position,
        expectedOccupant,
      );
      trackEvent("featured_position_updated", {
        slot: position ?? 0,
        cleared: position === null,
      });
      onSaved(result);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "The featured position could not be updated.",
      );
      await onConflict();
    } finally {
      setBusy(false);
    }
  }

  const displayTitle = post.title || "Untitled post";

  return (
    <PublicationModal
      title={allFull ? "Replace a featured position" : "Feature on author wall"}
      theme={theme}
      onClose={onClose}
    >
      <div className={styles.dialogBody}>
        <p>
          {allFull
            ? `All three featured positions are occupied. Choose which post to unstar so “${displayTitle}” can take its slot.`
            : `Choose a featured wall position for “${displayTitle}”.`}
        </p>
        <fieldset className={styles.slotList}>
          <legend>Featured positions</legend>
          {slots.map((slot) => {
            const current = occupants.get(slot);
            const currentTitle = current
              ? current.title || "Untitled post"
              : "Empty slot";
            const label = `Position ${slot} — ${currentTitle}`;
            return (
              <label key={slot} className={styles.slotOption}>
                <input
                  type="radio"
                  name="featured-slot"
                  value={slot}
                  checked={selected === slot}
                  onChange={() => setSelected(slot)}
                />
                <span>{label}</span>
              </label>
            );
          })}
        </fieldset>
        {error && (
          <p role="alert" className={styles.dialogError}>
            {error}
          </p>
        )}
        <div className={styles.dialogActions}>
          {post.featuredPosition !== null && (
            <button
              type="button"
              disabled={busy}
              aria-busy={busy || undefined}
              onClick={() => void submit(null)}
            >
              {busy ? (
                <>
                  <Spinner size={13} /> Removing…
                </>
              ) : (
                "Remove from featured"
              )}
            </button>
          )}
          <button type="button" disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className={styles.primary}
            disabled={busy || selected === post.featuredPosition}
            aria-busy={busy || undefined}
            onClick={() => void submit(selected)}
          >
            {busy ? (
              <>
                <Spinner size={13} /> Saving…
              </>
            ) : replacing ? (
              `Replace position ${selected}`
            ) : (
              `Feature at position ${selected}`
            )}
          </button>
        </div>
      </div>
    </PublicationModal>
  );
}
