import { createHmac } from "node:crypto";
import { isIPv6 } from "node:net";
import { extractClientIp } from "@/shared/server/honeypot";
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
  return isIPv6(ip) ? groups(ip).slice(0, 4).join(":") : ip;
}

/**
 * A same-day stand-in for "this browser" when it will not keep our cookie.
 *
 * It is an HMAC of the IP network and User-Agent, keyed by a salt derived from the server's
 * secret and today's date. The salt makes the value unguessable (the IPv4 space is small enough
 * to brute-force an unsalted hash) and changes every UTC day, so it cannot link a person across
 * days. The raw IP is never stored or forwarded. Returns `null` when the request carries no
 * client address, in which case there is no fallback.
 */
export function dailyFingerprint(
  request: Request,
  now: Date = new Date(),
): string | null {
  const ip = extractClientIp(request);
  if (!ip) return null;
  const agent = (request.headers.get("user-agent") ?? "").slice(0, 256);
  const day = now.toISOString().slice(0, 10);
  const salt = createHmac("sha256", signingKey("ZUKX_SERVICE_SIGNING_SECRET"))
    .update("visitor-fingerprint:" + day)
    .digest();
  return createHmac("sha256", salt)
    .update(networkOf(ip) + "\n" + agent)
    .digest("hex");
}
