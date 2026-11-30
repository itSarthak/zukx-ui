"use client";

import { useEffect, useRef, useState } from "react";
import { saveProfile } from "./profile";
import { SetupFrame } from "./SetupFrame";
import styles from "./setup.module.css";

export function FirstPostDemo({
  onComplete,
}: {
  onComplete: (path: string) => void;
}) {
  const [draft, setDraft] = useState(
    "Start with a moment, an idea, or something you learned today.",
  );
  const [title, setTitle] = useState("My first post");
  const [preview, setPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), [preview]);

  async function finish() {
    setSaving(true);
    setError(false);
    try {
      await saveProfile("onboarding/sample-complete", "POST");
      onComplete("/posts");
    } catch {
      setError(true);
      setSaving(false);
    }
  }

  return (
    <SetupFrame sample>
      <main className={styles.shell}>
        <h1 tabIndex={-1} ref={heading}>
          {preview ? "Draft preview." : "Write a sample post."}
        </h1>
        <p>
          {preview
            ? "See your sample in the reader layout."
            : "Try writing and previewing a post in this walkthrough."}
        </p>
        <section className={styles.card}>
          <div className={styles.fields}>
            {preview ? (
              <article className={styles.sampleArticle}>
                <h2>{title}</h2>
                <p>{draft}</p>
              </article>
            ) : (
              <>
                <label>
                  Title
                  <input
                    value={title}
                    maxLength={160}
                    onChange={(event) => setTitle(event.target.value)}
                  />
                </label>
                <label>
                  Sample post
                  <textarea
                    rows={7}
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                  />
                </label>
              </>
            )}
            {error && (
              <p role="alert">We couldn’t finish the walkthrough. Try again.</p>
            )}
          </div>
          <div className={styles.actions}>
            <button type="button" onClick={finish} disabled={saving}>
              Skip
            </button>
            {preview ? (
              <>
                <button
                  type="button"
                  onClick={() => setPreview(false)}
                  disabled={saving}
                >
                  Back to sample
                </button>
                <button
                  type="button"
                  className={styles.primary}
                  onClick={finish}
                  disabled={saving}
                >
                  Finish
                </button>
              </>
            ) : (
              <button
                type="button"
                className={styles.primary}
                onClick={() => setPreview(true)}
                disabled={saving}
              >
                Preview draft
              </button>
            )}
          </div>
        </section>
      </main>
    </SetupFrame>
  );
}
