"use client";

import {
  Check,
  Eye,
  Moon,
  Palette,
  Pencil,
  Shield,
  Sun,
  Trash2,
  User,
  X,
} from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import { toast } from "sonner";
import { uploadImage } from "@/features/canvas/BlockEditor";
import { Spinner, UploadOverlay } from "@/shared/ui/loading/LoadingPrimitives";
import { saveProfile, type AuthorProfile } from "@/features/onboarding/profile";
import { PublicationModal } from "@/features/publishing/PublicationModal";
import modal from "@/features/publishing/publishing.module.css";
import { imagePath } from "@/features/reader/reader-links";
import { playDeleteSound } from "@/shared/sound";
import {
  setWorkspaceAppearance,
  useWorkspaceAppearance,
  revealTheme,
} from "@/shared/workspace-appearance";
import {
  ImageCropDialog,
  loadCropCandidate,
  type CropCandidate,
} from "./ImageCropDialog";
import { paletteSwatches } from "@/shared/styles/palette-swatches";
import styles from "./settings.module.css";

type Profile = Pick<
  AuthorProfile,
  | "email"
  | "handle"
  | "firstName"
  | "lastName"
  | "bio"
  | "visibility"
  | "profileImageAssetId"
  | "wallCoverAssetId"
>;
type ImageField = "profileImageAssetId" | "wallCoverAssetId";
type TabKey = "appearance" | "profile" | "account";

const tabs: { key: TabKey; label: string; icon: typeof Palette }[] = [
  { key: "appearance", label: "Appearance", icon: Palette },
  { key: "profile", label: "Profile", icon: User },
  { key: "account", label: "Account settings", icon: Shield },
];

const palettes = [
  {
    value: "green",
    label: "Green",
    swatches: paletteSwatches("green"),
  },
  {
    value: "mono",
    label: "Monochrome",
    swatches: paletteSwatches("mono"),
  },
  {
    value: "blue",
    label: "Blue",
    swatches: paletteSwatches("blue"),
  },
] as const;

export function SettingsDialog({
  profile,
  onClose,
  onChange,
  theme,
  palette,
  onTheme,
  onPalette,
}: {
  profile: Partial<Profile>;
  onClose: () => void;
  onChange?: (profile: AuthorProfile) => void;
  theme?: string;
  palette?: string;
  onTheme?: (theme: string) => void;
  onPalette?: (palette: string) => void;
}) {
  const workspace = useWorkspaceAppearance();
  const activeTheme = theme ?? workspace.theme;
  const activePalette = palette ?? workspace.palette;
  const applyTheme =
    onTheme ?? ((value: string) => setWorkspaceAppearance("theme", value));
  const applyPalette =
    onPalette ?? ((value: string) => setWorkspaceAppearance("palette", value));

  const [activeTab, setActiveTab] = useState<TabKey>("appearance");
  const [savedBio, setSavedBio] = useState(profile.bio ?? "");
  const [bio, setBio] = useState(profile.bio ?? "");
  const [editingBio, setEditingBio] = useState(false);
  const [savedImages, setSavedImages] = useState({
    profileImageAssetId: profile.profileImageAssetId ?? null,
    wallCoverAssetId: profile.wallCoverAssetId ?? null,
  });
  const [images, setImages] = useState(savedImages);
  const [visibility, setVisibility] = useState(profile.visibility ?? "public");
  const [viewing, setViewing] = useState<{
    src: string;
    label: string;
  } | null>(null);
  const [cropCandidate, setCropCandidate] = useState<CropCandidate | null>(
    null,
  );
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploadingField, setUploadingField] = useState<ImageField | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  const baseId = useId();
  const tabRefs = useRef<Partial<Record<TabKey, HTMLButtonElement | null>>>({});
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const bioInputRef = useRef<HTMLTextAreaElement>(null);
  const viewerRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!viewing) return;
    const el = viewerRef.current;
    if (el?.showModal) el.showModal();
    else el?.setAttribute("open", "");
    return () => {
      if (el?.open) el.close?.();
    };
  }, [viewing]);

  async function perform(action: () => Promise<void>, failure: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
    } catch (err) {
      const message =
        err instanceof Error && err.message && err.message !== "Upload failed"
          ? err.message
          : failure;
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }

  function uploadReadyFile(field: ImageField, file: File) {
    setUploadingField(field);
    void perform(async () => {
      try {
        const next = await uploadImage(file);
        setImages((current) => ({ ...current, [field]: next }));
      } finally {
        setUploadingField(null);
      }
    }, "The image couldn’t be uploaded. Choose a supported image and try again.");
  }

  function uploadFile(field: ImageField, file: File | undefined) {
    if (!file) return;
    void loadCropCandidate(field, file).then((candidate) => {
      if (candidate) {
        if (cropCandidate) URL.revokeObjectURL(cropCandidate.url);
        setCropCandidate(candidate);
      } else {
        uploadReadyFile(field, file);
      }
    });
  }

  function selectTab(key: TabKey, focusTab = false) {
    setActiveTab(key);
    setError("");
    setNotice("");
    if (focusTab) tabRefs.current[key]?.focus();
  }

  function handleTabKeyDown(
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    let nextIndex: number | null = null;
    if (event.key === "ArrowDown" || event.key === "ArrowRight") {
      nextIndex = (index + 1) % tabs.length;
    } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
      nextIndex = (index - 1 + tabs.length) % tabs.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = tabs.length - 1;
    }
    if (nextIndex !== null) {
      event.preventDefault();
      selectTab(tabs[nextIndex].key, true);
    }
  }

  const displayName =
    [profile.firstName, profile.lastName].filter(Boolean).join(" ") ||
    (profile.handle ? "@" + profile.handle : "Author");
  const initials =
    displayName
      .replace(/^@/, "")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => [...part][0])
      .join("")
      .toUpperCase() || "A";

  const profileDirty =
    bio !== savedBio ||
    images.profileImageAssetId !== savedImages.profileImageAssetId ||
    images.wallCoverAssetId !== savedImages.wallCoverAssetId;

  const tabId = (key: TabKey) => `${baseId}-tab-${key}`;

  return (
    <PublicationModal
      title="Settings"
      className={styles.settingsModal}
      theme={activeTheme}
      palette={activePalette}
      onClose={onClose}
    >
      <div className={styles.layout}>
        <div
          className={styles.rail}
          role="tablist"
          aria-orientation="vertical"
          aria-label="Settings sections"
        >
          {tabs.map(({ key, label, icon: Icon }, index) => {
            const selected = activeTab === key;
            return (
              <button
                key={key}
                ref={(el) => {
                  tabRefs.current[key] = el;
                }}
                id={tabId(key)}
                type="button"
                role="tab"
                className={styles.tab}
                aria-selected={selected}
                tabIndex={selected ? 0 : -1}
                onClick={() => selectTab(key)}
                onKeyDown={(event) => handleTabKeyDown(event, index)}
              >
                <Icon size={16} aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        <div className={styles.content}>
          <div
            role="tabpanel"
            aria-labelledby={tabId("appearance")}
            hidden={activeTab !== "appearance"}
          >
            <div className={styles.panelBody}>
              <div className={styles.panelHeader}>
                <h3>Appearance</h3>
                <p>Choose your workspace mode and color theme.</p>
              </div>
              <fieldset className={styles.group}>
                <legend>Mode</legend>
                <div className={styles.choiceGrid}>
                  {[
                    { value: "light", label: "Light", icon: Sun },
                    { value: "dark", label: "Dark", icon: Moon },
                  ].map(({ value, label, icon: ModeIcon }) => (
                    <label key={value} className={styles.choiceCard}>
                      <input
                        type="radio"
                        name={`${baseId}-mode`}
                        value={value}
                        checked={activeTheme === value}
                        onChange={(event) =>
                          revealTheme(
                            event.currentTarget.closest("label") ??
                              event.currentTarget,
                            () => applyTheme(value),
                          )
                        }
                      />
                      <span className={styles.choiceLabel}>
                        <ModeIcon size={16} aria-hidden="true" />
                        {label}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <fieldset className={styles.group}>
                <legend>Theme</legend>
                <div className={styles.choiceGrid}>
                  {palettes.map((option) => (
                    <label key={option.value} className={styles.choiceCard}>
                      <input
                        type="radio"
                        name={`${baseId}-palette`}
                        value={option.value}
                        checked={activePalette === option.value}
                        onChange={() => applyPalette(option.value)}
                      />
                      <span>{option.label}</span>
                      <span className={styles.swatches} aria-hidden="true">
                        {option.swatches.map((color) => (
                          <i key={color} style={{ backgroundColor: color }} />
                        ))}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
          </div>

          <div
            role="tabpanel"
            aria-labelledby={tabId("profile")}
            hidden={activeTab !== "profile"}
          >
            <div className={styles.panelBody}>
              <div className={styles.panelHeader}>
                <h3>Profile</h3>
                <p>
                  Hover or focus your banner, avatar, or bio to update, view, or
                  remove them.
                </p>
              </div>
              <form
                className={styles.profileForm}
                onSubmit={(event) => {
                  event.preventDefault();
                  void perform(async () => {
                    const saved = await saveProfile("profile", "PATCH", {
                      bio,
                      ...images,
                    });
                    const nextBio = saved.bio ?? "";
                    const nextImages = {
                      profileImageAssetId: saved.profileImageAssetId ?? null,
                      wallCoverAssetId: saved.wallCoverAssetId ?? null,
                    };
                    setSavedBio(nextBio);
                    setBio(nextBio);
                    setSavedImages(nextImages);
                    setImages(nextImages);
                    setEditingBio(false);
                    onChange?.(saved);
                    setNotice("Profile saved");
                  }, "The profile couldn’t be saved. Try again.");
                }}
              >
                <div className={styles.profileCard}>
                  <div className={styles.banner}>
                    {uploadingField === "wallCoverAssetId" && (
                      <UploadOverlay label="Uploading…" />
                    )}
                    {images.wallCoverAssetId ? (
                      <Image
                        unoptimized
                        className={styles.bannerImg}
                        src={imagePath(images.wallCoverAssetId, true)}
                        alt="Wall cover preview"
                        width={600}
                        height={200}
                      />
                    ) : (
                      <span className={styles.bannerEmptyHint}>
                        Wall cover image
                      </span>
                    )}
                    <input
                      ref={coverInputRef}
                      className={styles.srFileInput}
                      type="file"
                      aria-label="Wall image"
                      accept="image/png,image/jpeg,image/gif"
                      disabled={busy}
                      onChange={(event) => {
                        uploadFile("wallCoverAssetId", event.target.files?.[0]);
                        event.target.value = "";
                      }}
                    />
                    <div
                      className={`${styles.hoverOverlay} ${styles.bannerOverlay}`}
                    >
                      <button
                        type="button"
                        className={styles.iconPill}
                        aria-label="Edit wall image"
                        title="Edit wall image"
                        disabled={busy}
                        onClick={() => coverInputRef.current?.click()}
                      >
                        <Pencil size={14} aria-hidden="true" />
                      </button>
                      {images.wallCoverAssetId && (
                        <>
                          <button
                            type="button"
                            className={styles.iconPill}
                            aria-label="View wall image"
                            title="View wall image"
                            onClick={() =>
                              setViewing({
                                src: imagePath(images.wallCoverAssetId!, true),
                                label: "Wall image",
                              })
                            }
                          >
                            <Eye size={14} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className={styles.iconPill}
                            aria-label="Remove wall image"
                            title="Remove wall image"
                            disabled={busy}
                            onClick={() => {
                              setImages((current) => ({
                                ...current,
                                wallCoverAssetId: null,
                              }));
                              playDeleteSound();
                            }}
                          >
                            <Trash2 size={14} aria-hidden="true" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <div className={styles.identityBand}>
                    <div className={styles.avatarRow}>
                      <div className={styles.avatarWrap}>
                        {uploadingField === "profileImageAssetId" && (
                          <UploadOverlay label="" />
                        )}
                        {images.profileImageAssetId ? (
                          <Image
                            unoptimized
                            className={styles.avatarImg}
                            src={imagePath(images.profileImageAssetId, true)}
                            alt="Profile image preview"
                            width={84}
                            height={84}
                          />
                        ) : (
                          <span aria-hidden="true">{initials}</span>
                        )}
                        <input
                          ref={avatarInputRef}
                          className={styles.srFileInput}
                          type="file"
                          aria-label="Profile image"
                          accept="image/png,image/jpeg,image/gif"
                          disabled={busy}
                          onChange={(event) => {
                            uploadFile(
                              "profileImageAssetId",
                              event.target.files?.[0],
                            );
                            event.target.value = "";
                          }}
                        />
                      </div>
                      <div
                        className={`${styles.hoverOverlay} ${styles.avatarOverlay} ${styles.avatarActions}`}
                      >
                        <button
                          type="button"
                          className={styles.iconPill}
                          aria-label="Edit profile image"
                          title="Edit profile image"
                          disabled={busy}
                          onClick={() => avatarInputRef.current?.click()}
                        >
                          <Pencil size={13} aria-hidden="true" />
                        </button>
                        {images.profileImageAssetId && (
                          <>
                            <button
                              type="button"
                              className={styles.iconPill}
                              aria-label="View profile image"
                              title="View profile image"
                              onClick={() =>
                                setViewing({
                                  src: imagePath(
                                    images.profileImageAssetId!,
                                    true,
                                  ),
                                  label: "Profile image",
                                })
                              }
                            >
                              <Eye size={13} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              className={styles.iconPill}
                              aria-label="Remove profile image"
                              title="Remove profile image"
                              disabled={busy}
                              onClick={() => {
                                setImages((current) => ({
                                  ...current,
                                  profileImageAssetId: null,
                                }));
                                playDeleteSound();
                              }}
                            >
                              <Trash2 size={13} aria-hidden="true" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    <div className={styles.meta}>
                      <h4>{displayName}</h4>
                      {profile.handle && (
                        <span className={styles.handle}>@{profile.handle}</span>
                      )}
                    </div>

                    <div className={styles.bioBlock}>
                      {editingBio ? (
                        <div className={styles.bioEditor}>
                          <textarea
                            ref={bioInputRef}
                            aria-label="Bio"
                            rows={3}
                            maxLength={1500}
                            value={bio}
                            onChange={(event) => setBio(event.target.value)}
                          />
                          <div className={styles.bioEditorActions}>
                            <button
                              type="button"
                              className={modal.button}
                              onClick={() => {
                                setBio(savedBio);
                                setEditingBio(false);
                              }}
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              className={modal.button}
                              onClick={() => setEditingBio(false)}
                            >
                              <Check size={14} aria-hidden="true" /> Done
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className={styles.bioHeader}>
                          <p
                            className={
                              bio
                                ? styles.bioText
                                : `${styles.bioText} ${styles.bioPlaceholder}`
                            }
                          >
                            {bio || "No bio yet. Add a short introduction."}
                          </p>
                          <div className={styles.bioActions}>
                            <button
                              type="button"
                              className={styles.bioActionBtn}
                              aria-label="Edit bio"
                              title="Edit bio"
                              onClick={() => {
                                setEditingBio(true);
                                requestAnimationFrame(() =>
                                  bioInputRef.current?.focus(),
                                );
                              }}
                            >
                              <Pencil size={13} aria-hidden="true" />
                            </button>
                            {bio && (
                              <button
                                type="button"
                                className={styles.bioActionBtn}
                                aria-label="Remove bio"
                                title="Remove bio"
                                onClick={() => {
                                  setBio("");
                                  playDeleteSound();
                                }}
                              >
                                <Trash2 size={13} aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className={styles.profileFooter}>
                  <span className={styles.dirtyHint}>
                    {profileDirty ? "Unsaved profile changes" : ""}
                  </span>
                  <button
                    type="submit"
                    className={modal.primary}
                    disabled={busy}
                    aria-busy={busy && !uploadingField ? true : undefined}
                  >
                    {busy && !uploadingField ? (
                      <>
                        <Spinner size={13} /> Saving…
                      </>
                    ) : (
                      "Save profile"
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>

          <div
            role="tabpanel"
            aria-labelledby={tabId("account")}
            hidden={activeTab !== "account"}
          >
            <div className={styles.panelBody}>
              <div className={styles.panelHeader}>
                <h3>Account settings</h3>
                <p>Manage identity details, wall visibility, and session.</p>
              </div>
              <div className={styles.card}>
                <dl className={styles.facts}>
                  <dt>Profile name</dt>
                  <dd>
                    {[profile.firstName, profile.lastName]
                      .filter(Boolean)
                      .join(" ") || "—"}
                  </dd>
                  <dt>Handle</dt>
                  <dd>@{profile.handle}</dd>
                  {profile.email && (
                    <>
                      <dt>Email</dt>
                      <dd>{profile.email}</dd>
                    </>
                  )}
                </dl>
              </div>

              <div className={styles.card}>
                <div className={styles.row}>
                  <div className={styles.rowDesc}>
                    <span>Private account</span>
                    <small>
                      Hide your wall, published posts, and media from signed-out
                      readers.
                    </small>
                  </div>
                  <span className={styles.value}>
                    <span>
                      {visibility === "private" ? "Private" : "Public"}
                    </span>
                    <button
                      className={styles.toggle}
                      type="button"
                      role="switch"
                      aria-label="Private account"
                      aria-checked={visibility === "private"}
                      disabled={busy}
                      onClick={() => {
                        const next =
                          visibility === "private" ? "public" : "private";
                        void perform(async () => {
                          const saved = await saveProfile(
                            "visibility",
                            "PATCH",
                            {
                              visibility: next,
                            },
                          );
                          setVisibility(saved.visibility ?? next);
                          onChange?.(saved);
                        }, "The privacy setting couldn’t be saved. Try again.");
                      }}
                    />
                  </span>
                </div>
              </div>

              <form
                action="/auth/sign-out"
                method="post"
                onSubmit={() => setSigningOut(true)}
              >
                <button
                  className={modal.button}
                  type="submit"
                  disabled={signingOut}
                  aria-busy={signingOut || undefined}
                >
                  {signingOut ? (
                    <>
                      <Spinner size={13} /> Signing out…
                    </>
                  ) : (
                    "Sign out"
                  )}
                </button>
              </form>
            </div>
          </div>

          {(error || notice) && (
            <div className={styles.feedback}>
              {error && (
                <p className={modal.error} role="alert">
                  {error}
                </p>
              )}
              {notice && <p role="status">{notice}</p>}
            </div>
          )}
        </div>
      </div>

      {viewing && (
        <dialog
          ref={viewerRef}
          className={styles.viewerDialog}
          aria-labelledby={`${baseId}-viewer-title`}
          onClose={() => setViewing(null)}
          onCancel={(event) => {
            event.preventDefault();
            setViewing(null);
          }}
        >
          <div className={styles.viewerHeader}>
            <h2 id={`${baseId}-viewer-title`}>{viewing.label}</h2>
            <button
              type="button"
              className={modal.close}
              aria-label="Close image preview"
              onClick={() => setViewing(null)}
            >
              <X size={17} />
            </button>
          </div>
          <Image
            unoptimized
            className={styles.viewerImg}
            src={viewing.src}
            alt={viewing.label}
            width={900}
            height={600}
          />
        </dialog>
      )}
      {cropCandidate && (
        <ImageCropDialog
          candidate={cropCandidate}
          busy={busy}
          onCancel={() => {
            URL.revokeObjectURL(cropCandidate.url);
            setCropCandidate(null);
          }}
          onConfirm={(croppedFile) => {
            const field = cropCandidate.field;
            URL.revokeObjectURL(cropCandidate.url);
            setCropCandidate(null);
            uploadReadyFile(field, croppedFile);
          }}
        />
      )}
    </PublicationModal>
  );
}
