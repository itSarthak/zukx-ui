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

export function SafeEmbed({
  url,
  html,
  scripts = false,
  height = 250,
}: {
  url?: string;
  html?: string;
  scripts?: boolean;
  height?: number;
}) {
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
        embedSrc
          ? undefined
          : '<meta http-equiv="Content-Security-Policy" content="' +
            policy +
            '">' +
            html
      }
      width="100%"
      height={clampedHeight}
    />
  );
}
