"use client";

import { useEffect, useRef, useState } from "react";
import { useWorkspaceAppearance } from "@/shared/workspace-appearance";
import styles from "./SafeEmbed.module.css";

export function safeHttpUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (
      !["https:", "http:"].includes(url.protocol) ||
      url.username ||
      url.password
    )
      return null;
    return url.href;
  } catch {
    return null;
  }
}

const DIRECT_VIDEO_EXT = /\.(mp4|webm|ogg|ogv|mov|m4v)(?:[?#]|$)/i;

function normalizeEmbedUrl(raw: string): string {
  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.replace(/^www\./i, "").toLowerCase();
    if (host === "youtu.be") {
      const id = parsed.pathname.split("/").filter(Boolean)[0];
      if (id)
        return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}`;
    }
    if (host === "youtube.com" || host === "m.youtube.com") {
      if (parsed.pathname === "/watch") {
        const id = parsed.searchParams.get("v");
        if (id)
          return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}`;
      }
      const shorts = /^\/shorts\/([^/?#]+)/.exec(parsed.pathname);
      if (shorts?.[1]) {
        return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(shorts[1])}`;
      }
    }
    if (host === "vimeo.com") {
      const id = /^\/(\d+)/.exec(parsed.pathname)?.[1];
      if (id) return `https://player.vimeo.com/video/${id}`;
    }
  } catch {
    // Fall back to the validated URL when parsing fails.
  }
  return raw;
}

function buildHtmlSrcDoc(
  html: string,
  policy: string,
  isDark: boolean,
): string {
  const scheme = isDark ? "dark" : "light";
  const background = isDark ? "#18221e" : "#ffffff";
  const foreground = isDark ? "#eaf3ed" : "#182520";
  const border = isDark ? "#394d42" : "#d7e2db";
  return (
    `<meta http-equiv="Content-Security-Policy" content="${policy}">` +
    `<meta name="viewport" content="width=device-width, initial-scale=1">` +
    `<meta name="color-scheme" content="${scheme}">` +
    `<style>` +
    `:root{color-scheme:${scheme};}` +
    `html,body{margin:0;padding:8px;background:${background};color:${foreground};` +
    `font-family:system-ui,-apple-system,sans-serif;overflow:auto;-webkit-overflow-scrolling:touch;}` +
    `a{color:inherit;}hr,table,th,td{border-color:${border};}` +
    `img,svg,video,canvas,table{max-width:100%;}` +
    `</style>` +
    html
  );
}

export function SafeEmbed({
  url,
  html,
  scripts = false,
  height = 250,
  theme,
}: {
  url?: string;
  html?: string;
  scripts?: boolean;
  height?: number;
  theme?: string;
}) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const { theme: workspaceTheme } = useWorkspaceAppearance();
  const [surfaceTheme, setSurfaceTheme] = useState<string | null>(null);

  useEffect(() => {
    if (theme) return;
    const frame = frameRef.current;
    const surface = frame?.closest<HTMLElement>("[data-theme]");
    if (!surface) return;
    const sync = () => {
      const next = surface.getAttribute("data-theme");
      setSurfaceTheme((prev) => (prev === next ? prev : next));
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(surface, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => observer.disconnect();
  }, [theme]);

  const resolvedTheme = theme ?? surfaceTheme ?? workspaceTheme;
  const isDark = resolvedTheme === "dark";

  const src = url ? safeHttpUrl(url) : null;
  if (!src && (url || !html)) return null;
  const clampedHeight = Math.max(80, Math.min(1200, height));
  if (src && DIRECT_VIDEO_EXT.test(src)) {
    return (
      <video
        controls
        playsInline
        preload="metadata"
        src={src}
        style={{
          width: "100%",
          maxHeight: clampedHeight,
          borderRadius: "var(--zukx-radius-content-card, 8px)",
          background: "#000",
        }}
      />
    );
  }
  const embedSrc = src ? normalizeEmbedUrl(src) : null;
  const policy = [
    "default-src 'none'",
    "img-src data:",
    "style-src 'unsafe-inline'",
    "form-action 'none'",
    scripts ? "script-src 'unsafe-inline'" : "script-src 'none'",
  ].join("; ");
  return (
    <iframe
      ref={frameRef}
      className={styles.frame}
      title={embedSrc ? "Embedded website" : "Embedded content"}
      referrerPolicy={
        embedSrc ? "strict-origin-when-cross-origin" : "no-referrer"
      }
      loading="lazy"
      sandbox={
        embedSrc
          ? "allow-scripts allow-same-origin allow-presentation allow-popups"
          : scripts
            ? "allow-scripts"
            : ""
      }
      allow={
        embedSrc
          ? "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          : undefined
      }
      allowFullScreen={Boolean(embedSrc)}
      src={embedSrc ?? undefined}
      srcDoc={
        embedSrc ? undefined : buildHtmlSrcDoc(html ?? "", policy, isDark)
      }
      width="100%"
      height={clampedHeight}
    />
  );
}
