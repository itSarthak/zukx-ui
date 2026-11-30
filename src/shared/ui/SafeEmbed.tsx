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
  const policy = [
    "default-src 'none'",
    "img-src data:",
    "style-src 'unsafe-inline'",
    "form-action 'none'",
    scripts ? "script-src 'unsafe-inline'" : "script-src 'none'",
  ].join("; ");
  return (
    <iframe
      title={src ? "Embedded website" : "Embedded content"}
      referrerPolicy="no-referrer"
      loading="lazy"
      sandbox={src || scripts ? "allow-scripts" : ""}
      src={src ?? undefined}
      srcDoc={
        src
          ? undefined
          : '<meta http-equiv="Content-Security-Policy" content="' +
            policy +
            '">' +
            html
      }
      width="100%"
      height={Math.max(80, Math.min(1200, height))}
    />
  );
}
