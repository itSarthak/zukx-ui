"use client";

import { useState } from "react";
import {
  Code2,
  Compass,
  Eye,
  FastForward,
  FileDown,
  Heading,
  Layers,
  ListTree,
  Lock,
  Moon,
  Palette,
  PenLine,
  Quote,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sun,
  Volume2,
} from "lucide-react";
import Image from "next/image";
import { PublicationModal } from "@/features/publishing/PublicationModal";
import styles from "./features-bento.module.css";

type FlowStage = "write" | "preview" | "skip";

const flowStages: Record<
  FlowStage,
  {
    label: string;
    title: string;
    description: string;
    image: string;
    imageAlt: string;
  }
> = {
  write: {
    label: "Write",
    title: "Draft calmly on a blank canvas",
    description:
      "Start with a blank page, paste rich text, or type / to drop in structured blocks with instant auto-save.",
    image: "/prototype/images/sunday-bakery.jpg",
    imageAlt: "Morning bakery writing draft thumbnail",
  },
  preview: {
    label: "Preview",
    title: "See what readers will see",
    description:
      "Inspect exact reader typography, outline navigation, and print styling before publishing live.",
    image: "/images/bento/bento-reader-wall.jpg",
    imageAlt: "Open linen journal reader preview thumbnail",
  },
  skip: {
    label: "Skip",
    title: "Skip straight to your workspace",
    description:
      "No forced setup hurdles—jump directly into Posts or Canvas anytime and reopen tours from Help.",
    image: "/images/bento/bento-hero-studio.jpg",
    imageAlt: "Minimalist studio desk thumbnail",
  },
};

const hubNodes = [
  {
    label: "Forest Green",
    color: "#215942",
    style: { top: "6px", left: "66px" },
    icon: Palette,
  },
  {
    label: "Slate Mono",
    color: "#252525",
    style: { top: "24px", right: "18px" },
    icon: Moon,
  },
  {
    label: "Editorial Blue",
    color: "#254f92",
    style: { bottom: "26px", right: "18px" },
    icon: Eye,
  },
  {
    label: "Light Mode",
    color: "#d99b26",
    style: { bottom: "6px", left: "66px" },
    icon: Sun,
  },
  {
    label: "Wide Width",
    color: "#7c5cbf",
    style: { bottom: "26px", left: "18px" },
    icon: Layers,
  },
  {
    label: "Smooth Outline",
    color: "#2e8b6d",
    style: { top: "24px", left: "18px" },
    icon: ListTree,
  },
] as const;

const editorialThumbs = [
  { src: "/images/bento/bento-hero-studio.jpg", alt: "Studio desk" },
  { src: "/prototype/images/sunday-bakery.jpg", alt: "Sunday bakery essay" },
  { src: "/images/bento/bento-reader-wall.jpg", alt: "Reader journal" },
  { src: "/images/bento/bento-publish.jpg", alt: "Published envelope" },
];

export function FeaturesBentoModal({
  theme,
  palette,
  onClose,
  onStartTour,
}: {
  theme?: string;
  palette?: string;
  onClose: () => void;
  onStartTour?: () => void;
}) {
  const [stage, setStage] = useState<FlowStage>("write");
  const [gaugeBoosted, setGaugeBoosted] = useState(false);
  const [privateSnapshot, setPrivateSnapshot] = useState(false);
  const [activeHubLabel, setActiveHubLabel] = useState(
    "Curated Palettes & Modes",
  );
  const activeStage = flowStages[stage];

  return (
    <PublicationModal
      title="ZUKX Features"
      className={styles.bentoDialog}
      theme={theme}
      palette={palette}
      wide
      onClose={onClose}
    >
      <div className={styles.scrollViewport}>
        <div className={styles.content}>
          <section
            className={styles.bentoGrid}
            aria-label="ZUKX application features"
          >
            {/* Col 1, Rows 1-3: Interactive UI Wireframe (Write / Preview / Skip) */}
            <article className={`${styles.card} ${styles.wireframeCard}`}>
              <div className={styles.wireframeStage}>
                <div className={styles.wireframeChrome}>
                  <span className={styles.trafficDots} aria-hidden="true">
                    <i style={{ background: "#f2746b" }} />
                    <i style={{ background: "#f0be4f" }} />
                    <i style={{ background: "#5cc47b" }} />
                  </span>
                  <div
                    className={styles.flowTabs}
                    role="tablist"
                    aria-label="Isolated Write, Preview, and Skip flow"
                  >
                    {(
                      [
                        ["write", PenLine],
                        ["preview", Eye],
                        ["skip", FastForward],
                      ] as const
                    ).map(([key, Icon]) => (
                      <button
                        key={key}
                        type="button"
                        role="tab"
                        aria-selected={stage === key}
                        className={styles.flowTab}
                        onClick={() => setStage(key)}
                      >
                        <Icon size={11} aria-hidden="true" />
                        {flowStages[key].label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className={styles.wireframeCanvas}>
                  <div
                    className={styles.wireframeSkeletonRow}
                    aria-hidden="true"
                  >
                    <span className={styles.wireframeTile} />
                    <span className={styles.wireframeTile} />
                    <span className={styles.wireframeTile} />
                    <span className={styles.wireframeTile} />
                  </div>
                  <div className={styles.wireframeSplit}>
                    <div className={styles.wireframeThumb}>
                      <Image
                        unoptimized
                        decoding="async"
                        src={activeStage.image}
                        alt={activeStage.imageAlt}
                        width={96}
                        height={80}
                      />
                    </div>
                    <div className={styles.wireframeLines} aria-hidden="true">
                      <i />
                      <i />
                      <i />
                    </div>
                  </div>
                </div>
              </div>
              <div className={styles.cardCopy}>
                <h4>{activeStage.title}</h4>
                <p>{activeStage.description}</p>
              </div>
            </article>

            {/* Col 2, Rows 1-2: Auto-Save & Recovery */}
            <article className={`${styles.card} ${styles.recoveryCard}`}>
              <div className={styles.iconEmblemTopRight} aria-hidden="true">
                <RefreshCw size={34} strokeWidth={1.5} />
              </div>
              <div className={styles.cardCopy}>
                <h4>Instant Sync &amp; Recovery</h4>
                <p>
                  Every keystroke saves automatically with browser recovery and
                  revision conflict guards.
                </p>
              </div>
            </article>

            {/* Col 3, Rows 1-2: Metric + Circular Editorial Photos */}
            <article className={`${styles.card} ${styles.metricCard}`}>
              <div className={styles.metricTop}>
                <span className={styles.metricTitle}>Modular Blocks</span>
                <div className={styles.metricValueRow}>
                  <span className={styles.metricNumber}>17</span>
                  <span className={styles.metricDelta}>Slash-ready</span>
                </div>
              </div>
              <div className={styles.avatarStack} aria-hidden="true">
                {editorialThumbs.map((thumb) => (
                  <span key={thumb.src} className={styles.avatarCircle}>
                    <Image
                      unoptimized
                      decoding="async"
                      src={thumb.src}
                      alt={thumb.alt}
                      width={48}
                      height={48}
                    />
                  </span>
                ))}
              </div>
            </article>

            {/* Col 4, Rows 1-2: Interactive Gauge (Outline Scroll & Audio) */}
            <article
              className={`${styles.card} ${styles.gaugeCard}`}
              data-boosted={gaugeBoosted || undefined}
              onClick={() => setGaugeBoosted((value) => !value)}
            >
              <div className={styles.gaugeWrap} aria-hidden="true">
                <svg className={styles.gaugeSvg} viewBox="0 0 128 70">
                  <path
                    d="M 16 62 A 48 48 0 0 1 112 62"
                    fill="none"
                    stroke="color-mix(in srgb, var(--zukx-color-border) 90%, transparent)"
                    strokeWidth="12"
                    strokeLinecap="round"
                  />
                  <path
                    d="M 16 62 A 48 48 0 0 1 92 22"
                    fill="none"
                    stroke="var(--zukx-color-primary)"
                    strokeWidth="12"
                    strokeLinecap="round"
                  />
                  <g className={styles.gaugeNeedle}>
                    <line
                      x1="64"
                      y1="62"
                      x2="42"
                      y2="24"
                      stroke="var(--zukx-color-muted)"
                      strokeWidth="3"
                      strokeLinecap="round"
                    />
                    <circle
                      cx="64"
                      cy="62"
                      r="6"
                      fill="var(--zukx-color-primary)"
                    />
                  </g>
                </svg>
              </div>
              <div className={styles.cardCopy}>
                <div
                  style={{ display: "flex", alignItems: "center", gap: "6px" }}
                >
                  <h4>Animated Outline</h4>
                  <Volume2 size={14} aria-hidden="true" />
                </div>
                <p>
                  Smooth heading jumps with retro scroll ticks and arrival
                  highlights.
                </p>
              </div>
            </article>

            {/* Col 2-3, Rows 3-4: Central Hero Card */}
            <article className={`${styles.card} ${styles.heroCard}`}>
              <svg
                className={styles.heroArcs}
                viewBox="0 0 400 220"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path
                  d="M 0 190 Q 95 40 165 220"
                  fill="none"
                  stroke="color-mix(in srgb, var(--zukx-color-primary) 16%, transparent)"
                  strokeWidth="38"
                />
                <path
                  d="M 235 220 Q 305 40 400 190"
                  fill="none"
                  stroke="color-mix(in srgb, var(--zukx-color-primary) 16%, transparent)"
                  strokeWidth="38"
                />
              </svg>
              <div className={styles.heroInner}>
                <span className={styles.eyebrow}>
                  <Sparkles size={13} aria-hidden="true" />
                  Writing made serene
                </span>
                <h3>ZUKX Makes Publishing Effortless</h3>
                <p>
                  Compose distraction-free, preview the exact reader layout, and
                  publish to your permanent <code>@handle</code> wall.
                </p>
                {onStartTour && (
                  <button
                    type="button"
                    className={styles.tourCta}
                    onClick={() => {
                      onClose();
                      onStartTour();
                    }}
                  >
                    <Compass size={14} aria-hidden="true" />
                    Start guided tour
                  </button>
                )}
              </div>
            </article>

            {/* Col 4, Rows 3-4: Interactive Snapshot & Privacy Card */}
            <article className={`${styles.card} ${styles.snapshotCard}`}>
              <div className={styles.iconEmblemTopRight} aria-hidden="true">
                {privateSnapshot ? (
                  <Lock size={34} strokeWidth={1.5} />
                ) : (
                  <ShieldCheck size={34} strokeWidth={1.5} />
                )}
              </div>
              <div className={styles.cardCopy}>
                <h4>Safe Live Snapshots</h4>
                <p>
                  {privateSnapshot
                    ? "Private mode hides your wall and posts from signed-out readers."
                    : "Edit published posts safely in draft before clicking Promote."}
                </p>
              </div>
              <button
                type="button"
                className={styles.interactivePill}
                data-active={privateSnapshot || undefined}
                onClick={() => setPrivateSnapshot((value) => !value)}
              >
                {privateSnapshot ? (
                  <>
                    <Lock size={12} aria-hidden="true" /> Private wall
                  </>
                ) : (
                  <>
                    <Eye size={12} aria-hidden="true" /> Public wall
                  </>
                )}
              </button>
            </article>

            {/* Col 1, Rows 4-6: Orbital Keyboard-First Canvas */}
            <article className={`${styles.card} ${styles.canvasCard}`}>
              <div className={styles.orbitalStage} aria-hidden="true">
                <svg className={styles.orbitalSvg} viewBox="0 0 160 120">
                  <ellipse
                    cx="80"
                    cy="60"
                    rx="62"
                    ry="22"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    transform="rotate(-24 80 60)"
                  />
                  <ellipse
                    cx="80"
                    cy="60"
                    rx="62"
                    ry="22"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    transform="rotate(24 80 60)"
                  />
                  <ellipse
                    cx="80"
                    cy="60"
                    rx="22"
                    ry="52"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                  />
                  <circle cx="80" cy="60" r="6" fill="currentColor" />
                </svg>
              </div>
              <div className={styles.cardCopy}>
                <h4>Keyboard-First Canvas</h4>
                <p>
                  Crafted for speed with <code>Ctrl/Cmd + B/I/K</code>{" "}
                  formatting, Alt-arrow block reordering, and clean undo
                  history.
                </p>
              </div>
            </article>

            {/* Col 2, Rows 5-6: Interactive Palette & Theme Icon Hub */}
            <article className={`${styles.card} ${styles.paletteHubCard}`}>
              <div className={styles.hubRing}>
                <div className={styles.hubCenter} aria-hidden="true">
                  <Image
                    unoptimized
                    src="/prototype/images/zukx-inkpot.svg"
                    alt=""
                    width={24}
                    height={24}
                    style={{ filter: "brightness(0) invert(1)" }}
                  />
                </div>
                {hubNodes.map((node) => {
                  const Icon = node.icon;
                  const selected = activeHubLabel === node.label;
                  return (
                    <button
                      key={node.label}
                      type="button"
                      className={styles.hubNode}
                      style={{ ...node.style, background: node.color }}
                      aria-label={node.label}
                      aria-pressed={selected}
                      title={node.label}
                      onClick={() => setActiveHubLabel(node.label)}
                    >
                      <Icon size={13} aria-hidden="true" />
                    </button>
                  );
                })}
              </div>
              <span className={styles.hubCaption}>{activeHubLabel}</span>
            </article>

            {/* Col 3-4, Rows 5-6: Wide Exports & Rich Blocks Card */}
            <article className={`${styles.card} ${styles.blocksWideCard}`}>
              <div className={styles.cardCopy}>
                <h4>3+ Export Formats &amp; Rich Media</h4>
                <p>
                  Export cleanly to PDF, Markdown, or TXT, crop cover photos
                  inline, and embed safe URL or HTML cards.
                </p>
              </div>
              <div className={styles.floatingDeck} aria-hidden="true">
                <span
                  className={`${styles.miniBlockCard} ${styles.miniBlockA}`}
                >
                  <Heading size={13} /> Heading
                </span>
                <span
                  className={`${styles.miniBlockCard} ${styles.miniBlockB}`}
                >
                  <Quote size={13} /> Pull quote
                </span>
                <span
                  className={`${styles.miniBlockCard} ${styles.miniBlockC}`}
                >
                  <FileDown size={13} /> PDF · MD · TXT
                </span>
                <span
                  className={`${styles.miniBlockCard} ${styles.miniBlockD}`}
                >
                  <Code2 size={13} /> Code block
                </span>
              </div>
            </article>
          </section>
        </div>
      </div>
    </PublicationModal>
  );
}
