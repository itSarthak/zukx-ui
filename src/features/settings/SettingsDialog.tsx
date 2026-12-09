"use client";

import {
  Bookmark,
  BookOpen,
  Check,
  CheckCircle2,
  Compass,
  Eye,
  HelpCircle,
  LayoutGrid,
  Moon,
  MoreVertical,
  Palette,
  Pencil,
  Settings,
  Sun,
  Trash2,
  User,
  X,
} from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { toast } from "sonner";
import { uploadImage } from "@/features/canvas/BlockEditor";
import { BookmarksTabPanel } from "@/features/engagement/components/BookmarksTabPanel";
import { Spinner, UploadOverlay } from "@/shared/ui/loading/LoadingPrimitives";
import { saveProfile, type AuthorProfile } from "@/features/onboarding/profile";
import modal from "@/features/publishing/publishing.module.css";
import { imagePath, wallPath } from "@/features/reader/reader-links";
import { LIVE_TOASTS_EVENT } from "@/features/engagement/state/useAuthorToasts";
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
import {
  SplitSettingsModal,
  type SplitSettingsGroup,
} from "@/shared/ui/SplitSettingsModal";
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
  | "liveActivityToasts"
>;
type ImageField = "profileImageAssetId" | "wallCoverAssetId";
type TabKey = "appearance" | "profile" | "bookmarks" | "account" | "help";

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
  onStartTour,
  onOpenFeatures,
  readerOnly = false,
  initialTab = "appearance",
}: {
  profile: Partial<Profile>;
  onClose: () => void;
  onChange?: (profile: AuthorProfile) => void;
  theme?: string;
  palette?: string;
  onTheme?: (theme: string) => void;
  onPalette?: (palette: string) => void;
  onStartTour?: () => void;
  onOpenFeatures?: () => void;
  readerOnly?: boolean;
  initialTab?: TabKey;
}) {
  const workspace = useWorkspaceAppearance();
  const activeTheme = theme ?? workspace.theme;
  const activePalette = palette ?? workspace.palette;
  const applyTheme =
    onTheme ?? ((value: string) => setWorkspaceAppearance("theme", value));
  const applyPalette =
    onPalette ?? ((value: string) => setWorkspaceAppearance("palette", value));

  const tabGroups = useMemo<SplitSettingsGroup<TabKey>[]>(() => {
    const workspaceItems: SplitSettingsGroup<TabKey>["items"] = [
      { key: "appearance", label: "Appearance", icon: Palette },
      ...(readerOnly && !profile.handle
        ? []
        : [{ key: "profile" as const, label: "Profile", icon: User }]),
    ];
    const generalItems: SplitSettingsGroup<TabKey>["items"] = [
      { key: "account", label: "Account", icon: Settings },
      ...(onStartTour || onOpenFeatures
        ? [{ key: "help" as const, label: "Help", icon: HelpCircle }]
        : []),
    ];
    return [
      { label: "Workspace", items: workspaceItems },
      {
        label: "Library",
        items: [{ key: "bookmarks", label: "Bookmarks", icon: Bookmark }],
      },
      { label: "General", items: generalItems },
    ];
  }, [readerOnly, profile.handle, onStartTour, onOpenFeatures]);

  const [activeTab, setActiveTab] = useState<TabKey>(initialTab);
  const [savedBio, setSavedBio] = useState(profile.bio ?? "");
  const [bio, setBio] = useState(profile.bio ?? "");
  const [editingBio, setEditingBio] = useState(false);
  const [savedImages, setSavedImages] = useState({
    profileImageAssetId: profile.profileImageAssetId ?? null,
    wallCoverAssetId: profile.wallCoverAssetId ?? null,
  });
  const [images, setImages] = useState(savedImages);
  const [visibility, setVisibility] = useState(profile.visibility ?? "public");
  const [liveToasts, setLiveToasts] = useState(
    profile.liveActivityToasts ?? false,
  );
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
  const [footerMenuOpen, setFooterMenuOpen] = useState(false);

  const baseId = useId();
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

  function selectTab(key: TabKey) {
    setActiveTab(key);
    setFooterMenuOpen(false);
    setError("");
    setNotice("");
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
    <SplitSettingsModal
      title="Settings"
      tablistLabel="Settings sections"
      groups={tabGroups}
      activeTab={activeTab}
      onSelectTab={selectTab}
      tabId={tabId}
      onClose={onClose}
      palette={activePalette}
      theme={activeTheme}
      railBottom={
        <>
          <div className={styles.utilityLinks}>
            <button
              type="button"
              className={styles.utilityLink}
              onClick={() => {
                selectTab("appearance");
                toast.info(
                  "Use Appearance, Profile, and Account tabs to configure your ZUKX workspace.",
                );
              }}
            >
              <BookOpen size={15} aria-hidden="true" />
              <span>Docs</span>
            </button>
            <a
              className={styles.utilityLink}
              href="mailto:noreply.pipelinemail@gmail.com"
            >
              <HelpCircle size={15} aria-hidden="true" />
              <span>Support</span>
            </a>
          </div>

          <div className={styles.userFooter}>
            <div className={styles.userAvatarWrap}>
              {images.profileImageAssetId ? (
                <Image
                  unoptimized
                  className={styles.userAvatarImg}
                  src={imagePath(images.profileImageAssetId, true)}
                  alt=""
                  width={34}
                  height={34}
                />
              ) : (
                <span aria-hidden="true">{initials}</span>
              )}
              <span className={styles.statusBadge} aria-hidden="true" />
            </div>

            <div className={styles.userMeta}>
              <span className={styles.userName}>{displayName}</span>
              <button
                type="button"
                className={styles.manageAccountLink}
                onClick={() => selectTab("account")}
              >
                Manage account
              </button>
            </div>

            <div className={styles.overflowWrap}>
              <button
                type="button"
                className={styles.overflowBtn}
                aria-label="Account menu"
                aria-expanded={footerMenuOpen}
                onClick={() => setFooterMenuOpen((open) => !open)}
              >
                <MoreVertical size={15} aria-hidden="true" />
              </button>
              {footerMenuOpen && (
                <div className={styles.overflowMenu} role="menu">
                  {profile.handle && (
                    <a
                      role="menuitem"
                      className={styles.overflowItem}
                      href={wallPath(profile.handle)}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => setFooterMenuOpen(false)}
                    >
                      View public wall
                    </a>
                  )}
                  <form
                    action="/auth/sign-out"
                    method="post"
                    onSubmit={() => setSigningOut(true)}
                  >
                    <button
                      role="menuitem"
                      type="submit"
                      className={styles.overflowItem}
                      disabled={signingOut}
                    >
                      {signingOut ? "Signing out…" : "Sign out"}
                    </button>
                  </form>
                </div>
              )}
            </div>
          </div>
        </>
      }
      footer={
        <button
          type="button"
          className={styles.closeFooterBtn}
          onClick={onClose}
        >
          Close
        </button>
      }
      extraDialogs={
        <>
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
        </>
      }
    >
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
          <hr className={styles.sectionDivider} />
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
          <hr className={styles.sectionDivider} />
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
                              src: imagePath(images.profileImageAssetId!, true),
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
            <h3>Account</h3>
            <p>
              Manage your account settings, visibility, and login credentials.
            </p>
          </div>

          <div className={styles.photoSection}>
            <span className={styles.fieldLabel}>Photo</span>
            <div className={styles.photoRow}>
              <div className={styles.squareAvatar}>
                {images.profileImageAssetId ? (
                  <Image
                    unoptimized
                    className={styles.avatarImg}
                    src={imagePath(images.profileImageAssetId, true)}
                    alt="Account photo"
                    width={52}
                    height={52}
                  />
                ) : (
                  <span aria-hidden="true">{initials}</span>
                )}
              </div>
              <button
                type="button"
                className={styles.inlineActionLink}
                disabled={busy}
                onClick={() => avatarInputRef.current?.click()}
              >
                Change photo
              </button>
            </div>
          </div>

          <hr className={styles.sectionDivider} />

          <div className={styles.fieldGrid}>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>First name</span>
              <input
                className={styles.fieldInput}
                type="text"
                readOnly
                value={profile.firstName || "—"}
              />
            </label>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>Last name</span>
              <input
                className={styles.fieldInput}
                type="text"
                readOnly
                value={profile.lastName || "—"}
              />
            </label>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>Email</span>
              <input
                className={styles.fieldInput}
                type="email"
                readOnly
                value={profile.email || "—"}
              />
            </label>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>Handle</span>
              <input
                className={styles.fieldInput}
                type="text"
                readOnly
                value={profile.handle ? `@${profile.handle}` : "—"}
              />
            </label>
          </div>

          <hr className={styles.sectionDivider} />

          <div className={styles.visibilitySection}>
            <div className={styles.row}>
              <div className={styles.rowDesc}>
                <span className={styles.fieldLabel}>Private account</span>
                <small>
                  Hide your wall, published posts, and media from signed-out
                  readers.
                </small>
              </div>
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
                    const next =
                      visibility === "private" ? "public" : "private";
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
            <div className={styles.statusLine}>
              <CheckCircle2 size={14} aria-hidden="true" />
              <span>
                {visibility === "private"
                  ? "Only you can view your wall and posts"
                  : "Public author wall active"}
              </span>
            </div>
          </div>

          <hr className={styles.sectionDivider} />

          <div className={styles.visibilitySection}>
            <div className={styles.row}>
              <div className={styles.rowDesc}>
                <span className={styles.fieldLabel}>Live activity toasts</span>
                <small>
                  While you write, show a brief toast when someone likes,
                  comments on, or replies to your work. Nothing is saved or
                  replayed.
                </small>
              </div>
              <span className={styles.value}>
                <span>{liveToasts ? "On" : "Off"}</span>
                <button
                  className={styles.toggle}
                  type="button"
                  role="switch"
                  aria-label="Live activity toasts"
                  aria-checked={liveToasts}
                  disabled={busy}
                  onClick={() => {
                    const next = !liveToasts;
                    void perform(async () => {
                      const saved = await saveProfile("profile", "PATCH", {
                        liveActivityToasts: next,
                      });
                      const value = saved.liveActivityToasts ?? next;
                      setLiveToasts(value);
                      window.dispatchEvent(
                        new CustomEvent(LIVE_TOASTS_EVENT, { detail: value }),
                      );
                      onChange?.(saved);
                    }, "The toast setting couldn’t be saved. Try again.");
                  }}
                />
              </span>
            </div>
          </div>

          <hr className={styles.sectionDivider} />

          <div className={styles.socialSection}>
            <span className={styles.fieldLabel}>Social login</span>
            <div className={styles.socialActions}>
              <div className={styles.outlinedPill}>
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    fill="#4285F4"
                    d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.54-5.17 3.54-8.87Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.3A7.2 7.2 0 0 1 4.9 12c0-.8.14-1.57.38-2.3V6.6H1.28a12 12 0 0 0 0 10.8l4-3.1Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.6l4 3.1C6.23 6.86 8.88 4.75 12 4.75Z"
                  />
                </svg>
                <span>Google Connected</span>
              </div>

              <form
                action="/auth/sign-out"
                method="post"
                onSubmit={() => setSigningOut(true)}
              >
                <button
                  className={styles.outlinedBtn}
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
        </div>
      </div>

      <div
        role="tabpanel"
        aria-labelledby={tabId("bookmarks")}
        hidden={activeTab !== "bookmarks"}
      >
        <div className={styles.panelBody}>
          <div className={styles.panelHeader}>
            <h3>Bookmarks</h3>
            <p>Articles you saved to read later.</p>
          </div>
          <hr className={styles.sectionDivider} />
          {activeTab === "bookmarks" && <BookmarksTabPanel />}
        </div>
      </div>

      {(onStartTour || onOpenFeatures) && (
        <div
          role="tabpanel"
          aria-labelledby={tabId("help")}
          hidden={activeTab !== "help"}
        >
          <div className={styles.panelBody}>
            <div className={styles.panelHeader}>
              <h3>Help</h3>
              <p>Guided walkthroughs and platform capabilities.</p>
            </div>
            <hr className={styles.sectionDivider} />
            <div className={styles.visibilitySection}>
              {onStartTour && (
                <div className={styles.row}>
                  <div className={styles.rowDesc}>
                    <span className={styles.fieldLabel}>Product tour</span>
                    <small>
                      Take a quick guided tour of the workspace controls.
                    </small>
                  </div>
                  <button
                    type="button"
                    className={styles.outlinedBtn}
                    onClick={() => {
                      onClose();
                      onStartTour();
                    }}
                  >
                    <Compass size={15} aria-hidden="true" />
                    <span>Product tour</span>
                  </button>
                </div>
              )}
              {onOpenFeatures && (
                <div className={styles.row}>
                  <div className={styles.rowDesc}>
                    <span className={styles.fieldLabel}>Features</span>
                    <small>
                      Explore writing, publishing, and reader engagement
                      highlights.
                    </small>
                  </div>
                  <button
                    type="button"
                    className={styles.outlinedBtn}
                    onClick={() => {
                      onClose();
                      onOpenFeatures();
                    }}
                  >
                    <LayoutGrid size={15} aria-hidden="true" />
                    <span>Features</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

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
    </SplitSettingsModal>
  );
}
