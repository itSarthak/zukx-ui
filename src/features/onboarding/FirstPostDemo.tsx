"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { saveProfile } from "./profile";
import { SetupFrame } from "./SetupFrame";
import styles from "./sample.module.css";

export function FirstPostDemo({
  onComplete,
}: {
  onComplete: (path: string) => void;
}) {
  const [draft, setDraft] = useState(
    "The bakery was the only place open. I bought a loaf, took the long way home, and ate the heel while it was still warm.",
  );
  const [title, setTitle] = useState("A slower Sunday");
  const [subtitle, setSubtitle] = useState(
    "A short walk before the city woke up.",
  );
  const [showExample, setShowExample] = useState(false);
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
    <SetupFrame sample preview={preview}>
      <main className={styles.workspace}>
        <div className={styles.intro}>
          <h1 tabIndex={-1} ref={heading}>
            {preview ? "See what readers will see." : "Make room to write."}
          </h1>
          <p>
            {preview
              ? "Preview your post, publish when it’s ready, and share a link anyone can open."
              : "Start with a blank page or paste a draft you already have. Preview your edits as you go."}
          </p>
        </div>
        <article className={styles.paper}>
          <header className={styles.paperToolbar}>
            <span className={styles.toolbarLabel}>
              <i className={styles.pageIcon} />
              {preview ? "Reader preview" : "Sample draft"}
            </span>
            {!preview && (
              <span className={styles.sampleStatus}>
                <span />
                Local draft
              </span>
            )}
          </header>
          <div className={styles.sampleContent}>
            {preview ? (
              <h2 className={styles.articleTitle}>{title}</h2>
            ) : (
              <input
                aria-label="Title"
                className={styles.articleTitle}
                value={title}
                maxLength={160}
                onChange={(event) => setTitle(event.target.value)}
              />
            )}
            <div className={styles.subtitleSlot}>
              {preview ? (
                <p className={styles.readerSubtitle}>{subtitle}</p>
              ) : (
                <div className={styles.subtitleEditor}>
                  <input
                    id="sample-subtitle"
                    value={subtitle}
                    maxLength={120}
                    onChange={(event) => setSubtitle(event.target.value)}
                  />
                  <label htmlFor="sample-subtitle">Sample subtitle</label>
                </div>
              )}
            </div>
            <figure className={styles.storyPhoto}>
              <Image
                src="/prototype/images/sunday-bakery.jpg"
                width={1280}
                height={654}
                alt="A warmly lit bakery on a quiet street at dawn"
              />
            </figure>
            {preview ? (
              <p className={styles.storyExcerpt}>{draft}</p>
            ) : (
              <textarea
                aria-label="Sample post"
                rows={2}
                className={styles.storyExcerpt}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
              />
            )}
            {preview && (
              <div className={styles.exampleShare}>
                <button
                  className={styles.textButton}
                  aria-expanded={showExample}
                  onClick={() => setShowExample(!showExample)}
                >
                  {showExample ? "Hide example link" : "See example link"}
                </button>
                {showExample && (
                  <p>
                    Example post link <code>/@example/a-slower-sunday</code>
                  </p>
                )}
              </div>
            )}
          </div>
        </article>
        {error && (
          <p role="alert">We couldn’t finish the walkthrough. Try again.</p>
        )}
        <div className={styles.screenActions}>
          {preview && (
            <button
              className={styles.textButton}
              disabled={saving}
              onClick={() => setPreview(false)}
            >
              Back to sample
            </button>
          )}
          <div className={styles.forwardActions}>
            {!preview && (
              <button
                className={styles.textButton}
                disabled={saving}
                onClick={finish}
              >
                Skip
              </button>
            )}
            <button
              className={styles.button + " " + styles.primary}
              disabled={saving}
              onClick={preview ? finish : () => setPreview(true)}
            >
              {preview ? "Finish" : "Preview sample"}
            </button>
          </div>
        </div>
      </main>
    </SetupFrame>
  );
}
