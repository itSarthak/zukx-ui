import { createHmac } from "node:crypto";
import { isIP, isIPv6 } from "node:net";
import { signingKey } from "@/shared/server/signed-token";

/** An IPv6 address as eight 16-bit groups, so any spelling of it compares equal. */
function groups(ip: string): string[] {
  const [head, tail = ""] = ip.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const fill = ip.includes("::") ? 8 - left.length - right.length : 0;
  return [...left, ...Array(Math.max(fill, 0)).fill("0"), ...right].map(
    (part) => part.toLowerCase().padStart(4, "0"),
  );
}

/**
 * The part of the address that identifies a network, not a device. A device's IPv6 privacy
 * address changes every day within its /64, so only the /64 is used.
 */
export function networkOf(ip: string): string {
  if (!isIPv6(ip)) return ip;
  const normalized = new URL(`http://[${ip}]/`).hostname.slice(1, -1);
  const expanded = groups(normalized);
  if (expanded.slice(0, 6).join(":") === "0000:0000:0000:0000:0000:ffff") {
    return expanded
      .slice(6)
      .flatMap((part) => [
        parseInt(part.slice(0, 2), 16),
        parseInt(part.slice(2), 16),
      ])
      .join(".");
  }
  return expanded.slice(0, 4).join(":");
}

export function normalizeIp(value: string): string | null {
  const ip = value.trim().toLowerCase();
  if (ip.includes("%") || !isIP(ip)) return null;
  if (!isIPv6(ip)) return ip;
  const normalized = new URL(`http://[${ip}]/`).hostname.slice(1, -1);
  return normalized.startsWith("::ffff:") ? networkOf(normalized) : normalized;
}

export function extractClientIp(request: Request): string | null {
  const cloudflare = normalizeIp(request.headers.get("cf-connecting-ip") ?? "");
  if (cloudflare) return cloudflare;

  const proxy = process.env.ZUKX_TRUSTED_PROXY_HEADER?.toLowerCase().trim();
  if (proxy === "x-real-ip" || proxy === "x-forwarded-for") {
    const value = request.headers.get(proxy) ?? "";
    return normalizeIp(
      proxy === "x-forwarded-for" ? value.split(",")[0] : value,
    );
  }
  return null;
}

export function dailyNetworkKey(
  ip: string,
  now = new Date(),
  secret: string | Buffer = signingKey("ZUKX_SERVICE_SIGNING_SECRET"),
): string {
  const day = now.toISOString().slice(0, 10);
  const salt = createHmac("sha256", secret)
    .update("client-network:" + day)
    .digest();
  return createHmac("sha256", salt).update(networkOf(ip)).digest("hex");
}
