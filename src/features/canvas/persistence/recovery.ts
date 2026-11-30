import type { RecoveryCopy } from "./draft-save";

type RecoveryEntry = { key: string; copy: RecoveryCopy; timestamp: number };

export function recoveryKey(postId: string) {
  return "zukx-draft-recovery:" + postId;
}

export function readRecovery(postId: string): RecoveryEntry | null {
  try {
    const prefix = recoveryKey(postId);
    const candidates: RecoveryEntry[] = [];
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index);
      if (!key || (key !== prefix && !key.startsWith(prefix + ":"))) continue;
      try {
        const entry = JSON.parse(localStorage.getItem(key) ?? "null");
        if (
          typeof entry?.base?.revision === "number" &&
          entry.base.revision > 0 &&
          typeof entry?.draft?.title === "string" &&
          typeof entry.draft.contentFormatVersion === "number" &&
          Array.isArray(entry.base.blocks) &&
          Array.isArray(entry.draft.blocks)
        ) {
          candidates.push({
            key,
            copy: entry,
            timestamp: Number(entry.timestamp) || 0,
          });
        }
      } catch {
        // A malformed copy does not prevent recovery from another tab.
      }
    }
    return candidates.sort((a, b) => b.timestamp - a.timestamp)[0] ?? null;
  } catch {
    return null;
  }
}

export function storeRecovery(key: string, copy: RecoveryCopy | null) {
  try {
    if (copy)
      localStorage.setItem(
        key,
        JSON.stringify({ ...copy, timestamp: Date.now() }),
      );
    else localStorage.removeItem(key);
  } catch {
    // Storage may be unavailable. The editor still retains the in-memory draft.
  }
}
