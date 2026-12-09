"use client";

import {
  type ReactNode,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  getSystemTheme,
  setWorkspaceAppearance,
  subscribeSystemTheme,
  useWorkspaceAppearance,
} from "@/shared/workspace-appearance";
import type { AuthorProfile } from "@/features/onboarding/profile";
import { FeaturesBentoModal } from "@/shared/ui/FeaturesBentoModal";
import { AppHeader } from "@/features/chrome/AppHeader";
import {
  LibraryArticle,
  LibrarySheet,
} from "@/features/engagement/components/LibrarySheet";
import { SettingsDialog } from "@/features/settings/SettingsDialog";
import { LibraryProvider } from "@/features/engagement/state/library";
import { AuthGateProvider } from "@/features/engagement/state/auth-gate";
import {
  ViewerProvider,
  useViewer,
} from "@/features/engagement/state/ViewerProvider";
import { wallPath } from "./reader-links";
import styles from "./reader.module.css";

export function ReaderShell(props: {
  handle?: string;
  name?: string;
  palette?: string;
  children: ReactNode;
}) {
  return (
    <ViewerProvider>
      <LibraryProvider>
        <ReaderChrome {...props} />
      </LibraryProvider>
    </ViewerProvider>
  );
}

function ReaderChrome({
  handle,
  palette,
  children,
}: {
  handle?: string;
  name?: string;
  palette?: string;
  children: ReactNode;
}) {
  const systemDark = useSyncExternalStore(
    subscribeSystemTheme,
    () => getSystemTheme() === "dark",
    () => false,
  );
  const [override, setOverride] = useState<boolean | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [featuresOpen, setFeaturesOpen] = useState(false);
  const [ownProfile, setOwnProfile] = useState<Partial<AuthorProfile> | null>(
    null,
  );
  const { viewer } = useViewer();
  const workspace = useWorkspaceAppearance();
  const dark = override ?? systemDark;
  const surface = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!viewer || !settingsOpen || ownProfile) return;
    let active = true;
    fetch("/api/me/profile", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<AuthorProfile>) : null))
      .then((loaded) => {
        if (active && loaded && typeof loaded === "object" && "id" in loaded) {
          setOwnProfile(loaded);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [viewer, settingsOpen, ownProfile]);
  useEffect(() => {
    const hide = (event: PageTransitionEvent) => {
      if (event.persisted && surface.current) surface.current.hidden = true;
    };
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", restore);
    return () => {
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", restore);
    };
  }, []);
  return (
    <div
      ref={surface}
      className={styles.publicReader}
      data-zukx-surface="workspace"
      data-theme={dark ? "dark" : "light"}
      data-palette={palette}
    >
      <AuthGateProvider>
        <a className={styles.skipLink} href="#reader-main">
          Skip to content
        </a>
        <AppHeader
          dark={dark}
          onToggleTheme={(nextDark) =>
            setOverride(nextDark === systemDark ? null : nextDark)
          }
          onOpenSettings={() => setSettingsOpen(true)}
          identity={
            handle && (
              <a className={styles.publicHandle} href={wallPath(handle)}>
                @{handle}
              </a>
            )
          }
        />
        <main id="reader-main" tabIndex={-1}>
          <LibrarySheet />
          <LibraryArticle>{children}</LibraryArticle>
        </main>
        {settingsOpen && (
          <SettingsDialog
            readerOnly={!ownProfile?.handle}
            profile={
              ownProfile ?? {
                firstName: viewer?.displayName ?? "",
                handle: undefined,
              }
            }
            theme={workspace.theme}
            palette={workspace.palette}
            onTheme={(value) => {
              setWorkspaceAppearance("theme", value);
              setOverride(value === "dark");
            }}
            onPalette={(value) => setWorkspaceAppearance("palette", value)}
            onChange={(updated) => setOwnProfile(updated)}
            onOpenFeatures={() => setFeaturesOpen(true)}
            onClose={() => setSettingsOpen(false)}
          />
        )}
        {featuresOpen && (
          <FeaturesBentoModal
            theme={dark ? "dark" : "light"}
            palette={palette ?? workspace.palette}
            onClose={() => setFeaturesOpen(false)}
          />
        )}
      </AuthGateProvider>
    </div>
  );
}
