import { AsyncLocalStorage } from "node:async_hooks";
import {
  dailyNetworkKey,
  extractClientIp,
} from "@/shared/server/client-network";

type RateLimiter = {
  limit(options: { key: string }): Promise<{ success: boolean }>;
};

export type ReadershipBindings = {
  READERSHIP_NEW_VISITOR?: RateLimiter;
  READERSHIP_WRITE?: RateLimiter;
  READERSHIP_COUNTS?: RateLimiter;
};

export const readershipBindings = new AsyncLocalStorage<ReadershipBindings>();
export const readershipRatePeriod = 60;

let warned = false;

/**
 * The bindings for this request. In production a missing binding means a limit is silently off
 * (for example the Node build, or a Worker deployed without them), so say so once in the logs.
 */
function bindings(): ReadershipBindings | undefined {
  const store = readershipBindings.getStore();
  if (
    !warned &&
    process.env.NODE_ENV === "production" &&
    (!store?.READERSHIP_NEW_VISITOR ||
      !store.READERSHIP_WRITE ||
      !store.READERSHIP_COUNTS)
  ) {
    warned = true;
    console.warn(
      "[readership] rate-limit bindings are missing; readership limits are off",
    );
  }
  return store;
}

/** Author count requests per account and minute; false when over the limit. */
export async function readershipCountsAllowed(
  account: string,
): Promise<boolean> {
  const counts = bindings()?.READERSHIP_COUNTS;
  if (!counts) return true;
  return (await counts.limit({ key: "account:" + account })).success;
}

export async function readershipLimit(
  request: Request,
  issueVisitor: boolean,
): Promise<"write" | "new-visitor" | null> {
  const store = bindings();
  const write = store?.READERSHIP_WRITE;
  const newVisitor = issueVisitor ? store?.READERSHIP_NEW_VISITOR : undefined;
  if (!write && !newVisitor) return null;

  const ip = extractClientIp(request);
  const key = ip ? dailyNetworkKey(ip) : "unknown";
  if (write && !(await write.limit({ key })).success) return "write";
  if (newVisitor && !(await newVisitor.limit({ key })).success)
    return "new-visitor";
  return null;
}
