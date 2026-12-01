import { NextResponse } from "next/server";

export const HONEYPOT_TRAP_PATH = "/api/client-verify";
export const HONEYPOT_INSPECT_PATH = "/api/me/honeypot";
export const HONEYPOT_TRAP_COOKIE = "zukx_trap";

const DEFAULT_BLOCK_TTL_MS = 60 * 60 * 1000;
const MAX_BLOCKED_CLIENTS = 10_000;
const MAX_RECENT_EVENTS = 200;

export type HoneypotEventType = "trap_hit" | "request_dropped";

export interface HoneypotEvent {
  id: number;
  type: HoneypotEventType;
  timestamp: string;
  ip: string | null;
  method: string;
  path: string;
  reason: string;
  userAgent: string;
}

export interface BlockedClientRecord {
  ip: string;
  reason: string;
  triggeredAt: string;
  expiresAt: string;
  expiresAtMs: number;
  hitCount: number;
  droppedCount: number;
  lastPath: string;
  userAgent: string;
}

export interface HoneypotSnapshot {
  summary: {
    totalTrapHits: number;
    totalDroppedRequests: number;
    activeBlockedCount: number;
    maxTrackedIps: number;
    maxRecentEvents: number;
    blockTtlSeconds: number;
  };
  blockedClients: Omit<BlockedClientRecord, "expiresAtMs">[];
  recentEvents: HoneypotEvent[];
}

interface HoneypotStore {
  blockedIps: Map<string, BlockedClientRecord>;
  recentEvents: HoneypotEvent[];
  nextEventId: number;
  totalTrapHits: number;
  totalDroppedRequests: number;
}

const STORE_KEY = Symbol.for("zukx.honeypot.store");

function getStore(): HoneypotStore {
  const globalStore = globalThis as typeof globalThis & {
    [STORE_KEY]?: HoneypotStore;
  };
  if (!globalStore[STORE_KEY]) {
    globalStore[STORE_KEY] = {
      blockedIps: new Map(),
      recentEvents: [],
      nextEventId: 1,
      totalTrapHits: 0,
      totalDroppedRequests: 0,
    };
  }
  return globalStore[STORE_KEY];
}

function blockTtlMs(): number {
  const raw = Number(process.env.ZUKX_HONEYPOT_BLOCK_TTL_SECONDS);
  if (Number.isFinite(raw) && raw > 0 && raw <= 7 * 24 * 60 * 60) {
    return Math.floor(raw * 1000);
  }
  return DEFAULT_BLOCK_TTL_MS;
}

function sanitizeHeaderValue(value: string | null, maxLength = 200): string {
  if (!value) return "";
  return value
    .replace(/[\r\n\t\x00-\x1f\x7f]/g, " ")
    .trim()
    .slice(0, maxLength);
}

function normalizeIp(raw: string): string | null {
  const cleaned = sanitizeHeaderValue(raw, 64);
  if (!cleaned) return null;
  const unmapped = cleaned.startsWith("::ffff:") ? cleaned.slice(7) : cleaned;
  return /^[0-9a-fA-F:.]{2,64}$/.test(unmapped) ? unmapped : null;
}

export function extractClientIp(request: Request): string | null {
  const cfIp = request.headers.get("cf-connecting-ip");
  if (cfIp) {
    const normalized = normalizeIp(cfIp);
    if (normalized) return normalized;
  }

  const realIp = request.headers.get("x-real-ip");
  if (realIp) {
    const normalized = normalizeIp(realIp);
    if (normalized) return normalized;
  }

  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0];
    if (first) {
      const normalized = normalizeIp(first);
      if (normalized) return normalized;
    }
  }

  return null;
}

export function hasTrapCookie(request: Request): boolean {
  const cookies = request.headers.get("cookie")?.split(";") ?? [];
  const prefix = `${HONEYPOT_TRAP_COOKIE}=`;
  return cookies.some((cookie) => cookie.trim() === `${prefix}1`);
}

function pruneExpired(store: HoneypotStore, now: number): void {
  for (const [ip, record] of store.blockedIps) {
    if (record.expiresAtMs <= now) {
      store.blockedIps.delete(ip);
    }
  }
}

function evictIfNeeded(store: HoneypotStore, now: number): void {
  if (store.blockedIps.size < MAX_BLOCKED_CLIENTS) return;
  pruneExpired(store, now);
  while (store.blockedIps.size >= MAX_BLOCKED_CLIENTS) {
    const oldestKey = store.blockedIps.keys().next().value;
    if (!oldestKey) break;
    store.blockedIps.delete(oldestKey);
  }
}

function pushEvent(
  store: HoneypotStore,
  event: Omit<HoneypotEvent, "id">,
): HoneypotEvent {
  const entry: HoneypotEvent = { id: store.nextEventId++, ...event };
  store.recentEvents.unshift(entry);
  if (store.recentEvents.length > MAX_RECENT_EVENTS) {
    store.recentEvents.length = MAX_RECENT_EVENTS;
  }
  return entry;
}

function requestPath(request: Request): string {
  try {
    return sanitizeHeaderValue(new URL(request.url).pathname, 200) || "/";
  } catch {
    return "/";
  }
}

export function recordHoneypotTrigger(
  request: Request,
  reason: string,
  now = Date.now(),
): { ip: string | null; expiresAt: string } {
  const store = getStore();
  const ttlMs = blockTtlMs();
  const expiresAtMs = now + ttlMs;
  const expiresAt = new Date(expiresAtMs).toISOString();
  const timestamp = new Date(now).toISOString();
  const ip = extractClientIp(request);
  const method = sanitizeHeaderValue(request.method, 16) || "GET";
  const path = requestPath(request);
  const userAgent = sanitizeHeaderValue(request.headers.get("user-agent"));
  const safeReason = sanitizeHeaderValue(reason, 64) || "trap_route";

  store.totalTrapHits += 1;

  if (ip) {
    const existing = store.blockedIps.get(ip);
    if (existing) {
      existing.reason = safeReason;
      existing.expiresAt = expiresAt;
      existing.expiresAtMs = expiresAtMs;
      existing.hitCount += 1;
      existing.lastPath = path;
      existing.userAgent = userAgent || existing.userAgent;
    } else {
      evictIfNeeded(store, now);
      store.blockedIps.set(ip, {
        ip,
        reason: safeReason,
        triggeredAt: timestamp,
        expiresAt,
        expiresAtMs,
        hitCount: 1,
        droppedCount: 0,
        lastPath: path,
        userAgent,
      });
    }
  }

  const event = pushEvent(store, {
    type: "trap_hit",
    timestamp,
    ip,
    method,
    path,
    reason: safeReason,
    userAgent,
  });

  console.warn("honeypot_triggered", event);
  return { ip, expiresAt };
}

export function checkAndRecordBlockedRequest(
  request: Request,
  now = Date.now(),
): BlockedClientRecord | { reason: "trap_cookie" } | null {
  const store = getStore();
  pruneExpired(store, now);

  const ip = extractClientIp(request);
  const record = ip ? store.blockedIps.get(ip) : undefined;
  const cookieTrapped = hasTrapCookie(request);

  if (!record && !cookieTrapped) return null;

  const timestamp = new Date(now).toISOString();
  const method = sanitizeHeaderValue(request.method, 16) || "GET";
  const path = requestPath(request);
  const userAgent = sanitizeHeaderValue(request.headers.get("user-agent"));
  const reason = record ? record.reason : "trap_cookie";

  store.totalDroppedRequests += 1;
  if (record) {
    record.droppedCount += 1;
    record.lastPath = path;
  }

  const event = pushEvent(store, {
    type: "request_dropped",
    timestamp,
    ip,
    method,
    path,
    reason,
    userAgent,
  });

  console.warn("honeypot_request_dropped", event);
  return record ?? { reason: "trap_cookie" };
}

export function buildBlockedResponse(
  request: Request,
  options: { setTrapCookie?: boolean } = {},
): NextResponse {
  const response = new NextResponse(null, {
    status: 403,
    headers: {
      "cache-control": "no-store",
      "x-zukx-blocked": "honeypot",
    },
  });
  if (options.setTrapCookie) {
    const secure = request.url.startsWith("https:");
    response.cookies.set(HONEYPOT_TRAP_COOKIE, "1", {
      httpOnly: true,
      secure,
      sameSite: "lax",
      path: "/",
      maxAge: Math.floor(blockTtlMs() / 1000),
    });
  }
  return response;
}

export function getHoneypotSnapshot(now = Date.now()): HoneypotSnapshot {
  const store = getStore();
  pruneExpired(store, now);

  const blockedClients = Array.from(store.blockedIps.values()).map(
    (record) => ({
      ip: record.ip,
      reason: record.reason,
      triggeredAt: record.triggeredAt,
      expiresAt: record.expiresAt,
      hitCount: record.hitCount,
      droppedCount: record.droppedCount,
      lastPath: record.lastPath,
      userAgent: record.userAgent,
    }),
  );

  return {
    summary: {
      totalTrapHits: store.totalTrapHits,
      totalDroppedRequests: store.totalDroppedRequests,
      activeBlockedCount: blockedClients.length,
      maxTrackedIps: MAX_BLOCKED_CLIENTS,
      maxRecentEvents: MAX_RECENT_EVENTS,
      blockTtlSeconds: Math.floor(blockTtlMs() / 1000),
    },
    blockedClients,
    recentEvents: [...store.recentEvents],
  };
}

export function clearHoneypotState(ip?: string | null): {
  clearedAll: boolean;
  removedIp: string | null;
} {
  const store = getStore();
  if (ip) {
    const normalized = normalizeIp(ip);
    if (normalized) {
      store.blockedIps.delete(normalized);
    }
    return { clearedAll: false, removedIp: normalized };
  }
  store.blockedIps.clear();
  store.recentEvents = [];
  store.totalTrapHits = 0;
  store.totalDroppedRequests = 0;
  return { clearedAll: true, removedIp: null };
}

export function isHoneypotAdmin(authorId: string): boolean {
  const allowlist = process.env.ZUKX_HONEYPOT_ADMIN_IDS;
  if (!allowlist || !allowlist.trim()) {
    return process.env.NODE_ENV !== "production";
  }
  const allowedIds = allowlist
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  return allowedIds.includes(authorId);
}
