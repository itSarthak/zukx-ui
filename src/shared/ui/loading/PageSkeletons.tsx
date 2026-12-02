import {
  Bold,
  ChevronDown,
  Code2,
  Eye,
  HelpCircle,
  Italic,
  Link2,
  List,
  Plus,
  Redo2,
  Settings,
  Underline,
  Undo2,
  Upload,
} from "lucide-react";
import { ColdStartHint, Skeleton } from "./LoadingPrimitives";
import styles from "./loading.module.css";

/** Reusable dashboard skeleton for `/` — keeps static chrome/labels intact, skeletonizes only API data. */
export function DashboardSkeleton() {
  return (
    <div
      className={styles.pageShell}
      aria-busy="true"
      aria-label="Loading posts"
    >
      <header className={styles.topChrome}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- Static SVG mark in loading shell. */}
          <img
            src="/prototype/images/zukx-inkpot.svg"
            alt="ZUKX"
            width={29}
            height={29}
          />
          <span
            aria-hidden="true"
            style={{
              width: 1,
              height: 20,
              background: "var(--zukx-color-border, #d7e2db)",
            }}
          />
          <Skeleton width={96} height={14} />
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button
            type="button"
            disabled
            className={`${styles.staticChromeBtn} ${styles.staticChromePrimary}`}
          >
            <Plus size={15} aria-hidden="true" />
            <span>Create blog</span>
          </button>
          <button
            type="button"
            disabled
            aria-label="Settings"
            className={styles.staticChromeBtn}
            style={{ padding: "0 9px" }}
          >
            <Settings size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled
            aria-label="Help"
            className={styles.staticChromeBtn}
            style={{ padding: "0 9px" }}
          >
            <HelpCircle size={16} aria-hidden="true" />
          </button>
        </div>
      </header>
      <main className={styles.pageMain}>
        <div className={styles.sheetCard}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <h1 className={styles.staticTitle}>Posts</h1>
            <Skeleton width={56} height={14} />
          </div>
          <div className={styles.staticLabels} aria-hidden="true">
            <span>Title</span>
            <span>Status</span>
          </div>
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className={styles.rowSkeleton}>
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                  flex: 1,
                }}
              >
                <Skeleton width={`${55 + (row % 3) * 12}%`} height={16} />
                <Skeleton width="24%" height={11} />
              </div>
              <Skeleton width={70} height={22} radius={999} />
            </div>
          ))}
        </div>
        <div className={styles.statusRow}>
          <ColdStartHint active />
        </div>
      </main>
    </div>
  );
}

const CANVAS_MENUS = [
  "File",
  "Edit",
  "View",
  "Insert",
  "Format",
  "Tools",
  "Help",
];

/** Reusable editor canvas skeleton for `/posts/[postId]`, keeping static menus/toolbar/buttons and fitting in 1 viewport. */
export function CanvasSkeleton() {
  return (
    <div
      className={styles.pageShell}
      style={{
        height: "100dvh",
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
      }}
      aria-busy="true"
      aria-label="Loading editor"
    >
      <header className={styles.topChrome} style={{ flexShrink: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- Static SVG mark in loading shell. */}
          <img
            src="/prototype/images/zukx-inkpot.svg"
            alt="ZUKX"
            width={26}
            height={26}
          />
          <nav className={styles.staticMenuBar} aria-hidden="true">
            {CANVAS_MENUS.map((label) => (
              <span key={label}>{label}</span>
            ))}
          </nav>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Skeleton width={52} height={13} />
          <button type="button" disabled className={styles.staticChromeBtn}>
            <Eye size={14} aria-hidden="true" />
            <span>Preview</span>
          </button>
          <button
            type="button"
            disabled
            className={`${styles.staticChromeBtn} ${styles.staticChromePrimary}`}
          >
            <Upload size={14} aria-hidden="true" />
            <span>Publish</span>
          </button>
        </div>
      </header>
      <div className={styles.staticToolbar} aria-hidden="true">
        <Undo2 size={15} />
        <Redo2 size={15} />
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 4,
            fontSize: "0.75rem",
          }}
        >
          Text <ChevronDown size={13} />
        </span>
        <Bold size={15} />
        <Italic size={15} />
        <Underline size={15} />
        <Code2 size={15} />
        <Link2 size={15} />
        <List size={15} />
      </div>
      <main
        className={styles.pageMain}
        style={{
          maxWidth: 740,
          width: "100%",
          padding: "18px clamp(16px, 4vw, 32px) 20px",
          gap: 12,
          flex: 1,
          minHeight: 0,
        }}
      >
        <div
          className={styles.sheetCard}
          style={{ padding: "26px 32px", gap: 14 }}
        >
          <Skeleton width="72%" height={30} />
          <Skeleton width="46%" height={14} />
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 8,
              marginTop: 4,
            }}
          >
            <Skeleton width="100%" height={13} />
            <Skeleton width="94%" height={13} />
            <Skeleton width="78%" height={13} />
          </div>
          <Skeleton width="36%" height={20} style={{ marginTop: 2 }} />
          <Skeleton width="100%" height={96} radius={10} />
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <Skeleton width="95%" height={13} />
            <Skeleton width="72%" height={13} />
          </div>
        </div>
        <div className={styles.statusRow} style={{ paddingTop: 0 }}>
          <ColdStartHint active />
        </div>
      </main>
    </div>
  );
}

/** Reusable centered card skeleton for `/onboarding`. */
export function OnboardingSkeleton() {
  return (
    <div
      className={styles.centeredMain}
      aria-busy="true"
      aria-label="Loading setup"
    >
      <div className={styles.onboardingCard}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <span
            style={{
              fontSize: "0.8125rem",
              fontWeight: 600,
              color: "var(--zukx-color-muted, #506159)",
            }}
          >
            Account setup
          </span>
          <Skeleton width={64} height={12} />
        </div>
        <Skeleton width="70%" height={26} />
        <Skeleton width="90%" height={14} />
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 12,
            marginTop: 8,
          }}
        >
          <Skeleton width="100%" height={42} />
          <Skeleton width="100%" height={42} />
        </div>
        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            marginTop: 8,
          }}
        >
          <button
            type="button"
            disabled
            className={`${styles.staticChromeBtn} ${styles.staticChromePrimary}`}
          >
            Next
          </button>
        </div>
        <div className={styles.statusRow}>
          <ColdStartHint active />
        </div>
      </div>
    </div>
  );
}

/** Reusable public author wall skeleton (used by `/[authorHandle]/loading.tsx` and `WallPreview`). */
export function WallSkeleton({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={compact ? undefined : styles.pageShell}
      aria-busy="true"
      aria-label="Loading author wall"
    >
      <div
        className={compact ? undefined : styles.pageMain}
        style={
          compact
            ? { display: "flex", flexDirection: "column", gap: 18 }
            : undefined
        }
      >
        <div
          className={styles.wallBanner}
          style={compact ? { height: 130 } : undefined}
        >
          <Skeleton width="100%" height="100%" radius={14} />
        </div>
        <div className={styles.wallHeader}>
          <Skeleton
            width={compact ? 56 : 76}
            height={compact ? 56 : 76}
            radius={999}
          />
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 8,
              flex: 1,
            }}
          >
            <Skeleton width="40%" height={22} />
            <Skeleton width="26%" height={13} />
            <Skeleton width="68%" height={13} />
          </div>
        </div>
        <h2 className={styles.staticSectionTitle}>Featured</h2>
        <div className={styles.featureGrid}>
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className={styles.sheetCard}
              style={{ padding: 14, gap: 10 }}
            >
              <Skeleton width="100%" height={compact ? 90 : 120} radius={10} />
              <Skeleton width="75%" height={16} />
              <Skeleton width="55%" height={12} />
            </div>
          ))}
        </div>
        <h2 className={styles.staticSectionTitle}>All articles</h2>
        <div className={styles.statusRow}>
          <ColdStartHint active />
        </div>
      </div>
    </div>
  );
}

/** Reusable public article skeleton for `/[authorHandle]/[blogSlug]`. */
export function ArticleSkeleton() {
  return (
    <div
      className={styles.pageShell}
      aria-busy="true"
      aria-label="Loading article"
    >
      <main className={styles.pageMain} style={{ maxWidth: 740 }}>
        <div
          className={styles.sheetCard}
          style={{ padding: "36px 32px", gap: 18 }}
        >
          <Skeleton width="30%" height={13} />
          <Skeleton width="82%" height={36} />
          <Skeleton width="60%" height={16} />
          <Skeleton width="100%" height={200} radius={12} />
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <Skeleton width="100%" height={15} />
            <Skeleton width="95%" height={15} />
            <Skeleton width="88%" height={15} />
            <Skeleton width="72%" height={15} />
          </div>
        </div>
        <div className={styles.statusRow}>
          <ColdStartHint active />
        </div>
      </main>
    </div>
  );
}
