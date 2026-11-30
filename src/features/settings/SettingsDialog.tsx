"use client";

import { useState } from "react";
import Image from "next/image";
import { uploadImage } from "@/features/canvas/BlockEditor";
import { PublicationModal } from "@/features/publishing/PublicationModal";
import { imagePath } from "@/features/reader/reader-links";
import { saveProfile, type AuthorProfile } from "@/features/onboarding/profile";
import modal from "@/features/publishing/publishing.module.css";
import styles from "./settings.module.css";

type Profile = Pick<
  AuthorProfile,
  | "handle"
  | "firstName"
  | "lastName"
  | "bio"
  | "visibility"
  | "profileImageAssetId"
  | "wallCoverAssetId"
>;
type ImageField = "profileImageAssetId" | "wallCoverAssetId";

export function SettingsDialog({
  profile,
  onClose,
  onChange,
  theme = "light",
  onTheme,
}: {
  profile: Partial<Profile>;
  onClose: () => void;
  onChange?: (profile: AuthorProfile) => void;
  theme?: string;
  onTheme?: (theme: string) => void;
}) {
  const [bio, setBio] = useState(profile.bio ?? "");
  const [images, setImages] = useState({
    profileImageAssetId: profile.profileImageAssetId ?? null,
    wallCoverAssetId: profile.wallCoverAssetId ?? null,
  });
  const [visibility, setVisibility] = useState(profile.visibility ?? "public");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function perform(action: () => Promise<void>, failure: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
    } catch {
      setError(failure);
    } finally {
      setBusy(false);
    }
  }

  function image(field: ImageField, label: string) {
    const id = images[field];
    return (
      <div className={styles.imageRow}>
        {id && (
          <Image
            unoptimized
            src={imagePath(id, true)}
            alt=""
            width={68}
            height={68}
          />
        )}
        <label className={modal.field}>
          {label}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            disabled={busy}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file)
                void perform(async () => {
                  const next = await uploadImage(file);
                  setImages((current) => ({ ...current, [field]: next }));
                }, "The image couldn’t be uploaded. Choose a supported image and try again.");
            }}
          />
        </label>
        {id && (
          <button
            className={modal.button}
            type="button"
            disabled={busy}
            onClick={() =>
              setImages((current) => ({ ...current, [field]: null }))
            }
          >
            Remove
          </button>
        )}
      </div>
    );
  }

  return (
    <PublicationModal title="Settings" theme={theme} onClose={onClose}>
      <div className={modal.body}>
        {onTheme && (
          <section className={styles.section}>
            <h3>Theme</h3>
            <div className={styles.row}>
              <span>Dark mode</span>
              <span className={styles.value}>
                {theme === "dark" ? "Dark" : "Light"}
                <button
                  className={styles.toggle}
                  type="button"
                  role="switch"
                  aria-label="Dark mode"
                  aria-checked={theme === "dark"}
                  onClick={() => onTheme(theme === "dark" ? "light" : "dark")}
                />
              </span>
            </div>
          </section>
        )}
        <section className={styles.section}>
          <h3>Profile</h3>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void perform(async () => {
                const saved = await saveProfile("profile", "PATCH", {
                  bio,
                  ...images,
                });
                setBio(saved.bio ?? "");
                onChange?.(saved);
                setNotice("Profile saved");
              }, "The profile couldn’t be saved. Try again.");
            }}
          >
            {image("profileImageAssetId", "Profile image")}
            {image("wallCoverAssetId", "Wall image")}
            <label className={modal.field}>
              Bio
              <textarea
                rows={3}
                maxLength={1500}
                value={bio}
                onChange={(event) => setBio(event.target.value)}
              />
            </label>
            <button type="submit" className={modal.primary} disabled={busy}>
              Save profile
            </button>
          </form>
        </section>
        <section className={styles.section}>
          <h3>Account Settings</h3>
          <dl className={styles.facts}>
            <dt>Profile name</dt>
            <dd>
              {[profile.firstName, profile.lastName]
                .filter(Boolean)
                .join(" ") || "—"}
            </dd>
            <dt>Handle</dt>
            <dd>@{profile.handle}</dd>
          </dl>
          <form action="/auth/sign-out" method="post">
            <button className={modal.button} type="submit">
              Sign out
            </button>
          </form>
          <div className={styles.row}>
            <span>Private account</span>
            <span className={styles.value}>
              <span>{visibility === "private" ? "Private" : "Public"}</span>
              <button
                className={styles.toggle}
                type="button"
                role="switch"
                aria-label="Private account"
                aria-checked={visibility === "private"}
                disabled={busy}
                onClick={() => {
                  const next = visibility === "private" ? "public" : "private";
                  void perform(async () => {
                    const saved = await saveProfile("visibility", "PATCH", {
                      visibility: next,
                    });
                    setVisibility(saved.visibility ?? next);
                    onChange?.(saved);
                  }, "The privacy setting couldn’t be saved. Try again.");
                }}
              />
            </span>
          </div>
        </section>
        {error && (
          <p className={modal.error} role="alert">
            {error}
          </p>
        )}
        {notice && <p role="status">{notice}</p>}
      </div>
    </PublicationModal>
  );
}
