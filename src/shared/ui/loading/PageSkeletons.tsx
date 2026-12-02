import { ColdStartHint, Skeleton } from "./LoadingPrimitives";
import styles from "./loading.module.css";

/** Reusable dashboard skeleton for `/` while SSR loads profile & posts. */
export function DashboardSkeleton() {
  return (
    <div
      className={styles.pageShell}
      aria-busy="true"
      aria-label="Loading posts"
    >
      <header className={styles.topChrome}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <Skeleton width={28} height={28} radius={999} />
          <Skeleton width={110} height={14} />
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Skeleton width={120} height={34} radius={999} />
          <Skeleton width={34} height={34} radius={999} />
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
            <Skeleton width={90} height={24} />
            <Skeleton width={56} height={14} />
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

/** Reusable editor canvas skeleton for `/posts/[postId]`, sized to fit within one viewport without scrolling. */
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
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Skeleton width={28} height={28} radius={8} />
          <Skeleton width={46} height={14} />
          <Skeleton width={42} height={14} />
          <Skeleton width={50} height={14} />
          <Skeleton width={52} height={14} />
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Skeleton width={58} height={14} />
          <Skeleton width={76} height={30} radius={999} />
          <Skeleton width={88} height={30} radius={999} />
          <Skeleton width={30} height={30} radius={999} />
        </div>
      </header>
      <main
        className={styles.pageMain}
        style={{
          maxWidth: 740,
          width: "100%",
          padding: "20px clamp(16px, 4vw, 32px) 24px",
          gap: 14,
          flex: 1,
          minHeight: 0,
        }}
      >
        <div
          className={styles.sheetCard}
          style={{ padding: "28px 32px", gap: 16 }}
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
          <Skeleton width="36%" height={20} style={{ marginTop: 4 }} />
          <Skeleton width="100%" height={112} radius={10} />
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <Skeleton width="95%" height={13} />
            <Skeleton width="72%" height={13} />
          </div>
        </div>
        <div className={styles.statusRow} style={{ paddingTop: 2 }}>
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
        <Skeleton width={90} height={12} />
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
          style={{ display: "flex", justifyContent: "flex-end", marginTop: 8 }}
        >
          <Skeleton width={96} height={36} radius={999} />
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
          <Skeleton width="100%" height={220} radius={12} />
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
