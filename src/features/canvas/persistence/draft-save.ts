import { fetchWithTimeout } from "@/shared/ui/loading/retry-action";
import type { Block } from "../blocks/block-registry";
import type { Draft } from "../canvas-store";

export const MAX_SAVE_ATTEMPTS = 4;
const RETRY_BACKOFF_MS = [1_000, 2_000, 4_000] as const;

export type SavedDraft = Draft & { revision: number; status?: string };
export type SaveStatus =
  | "saved"
  | "pending"
  | "saving"
  | "failed"
  | "conflict"
  | "recovery";
type SaveMethod = "PATCH" | "PUT";

type Operation =
  | { op: "delete"; id: string }
  | { op: "update"; id: string; changes: Record<string, unknown> }
  | { op: "insert"; id: string; block: Block; afterId: string | null }
  | { op: "move"; id: string; afterId: string | null };

type DraftPatch = {
  contentFormatVersion: number;
  operations: Operation[];
  metadata: Partial<Omit<Draft, "contentFormatVersion" | "blocks">>;
};

type DraftTransport = {
  load: () => Promise<SavedDraft>;
  save: (
    revision: number,
    method: SaveMethod,
    body: Draft | DraftPatch,
  ) => Promise<SavedDraft>;
};

export type RecoveryCopy = { base: SavedDraft; draft: Draft };

export type SaveState = {
  revision: number;
  draft: Draft;
  status: SaveStatus;
  readOnly: boolean;
  postStatus?: string;
  recovery: RecoveryCopy | null;
  retryAttempt?: number;
  retryExhausted?: boolean;
  validationError?: string | null;
};

export function draftValidationError(draft: Draft): string | null {
  const missingAltCount = draft.blocks.filter(
    (block) =>
      block.type === "image" &&
      Boolean(block.assetId) &&
      !block.decorative &&
      !(block.alt ?? "").trim(),
  ).length;
  if (missingAltCount === 0) return null;
  return missingAltCount === 1
    ? "Add alt text for the image or mark it as decorative to sync."
    : "Add alt text for images or mark them as decorative to sync.";
}

export function documentOf(value: Draft): Draft {
  return {
    title: value.title,
    blocks: value.blocks,
    contentFormatVersion: value.contentFormatVersion,
    description: value.description ?? "",
    thumbnailAssetId: value.thumbnailAssetId ?? null,
    tagLabels: value.tagLabels ?? [],
    canonicalUrlOverride: value.canonicalUrlOverride ?? null,
    readerThemeCode: value.readerThemeCode ?? 2,
    wide: value.wide ?? false,
  };
}

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, content]) => [key, canonicalize(content)]),
    );
  }
  return value;
}

function equal(a: unknown, b: unknown) {
  return JSON.stringify(canonicalize(a)) === JSON.stringify(canonicalize(b));
}

function patch(previous: Draft, next: Draft): DraftPatch {
  const {
    blocks: original,
    contentFormatVersion: originalVersion,
    ...originalMetadata
  } = documentOf(previous);
  const { blocks, contentFormatVersion, ...metadata } = documentOf(next);
  const operations: Operation[] = [];
  const ordered = original.map((block) => block.id);
  const byId = new Map(original.map((block) => [block.id, block]));
  const updated = new Set(blocks.map((block) => block.id));

  original.forEach(({ id }) => {
    if (updated.has(id)) return;
    operations.push({ op: "delete", id });
    ordered.splice(ordered.indexOf(id), 1);
  });

  blocks.forEach((block, index) => {
    const { id } = block;
    const afterId = blocks[index - 1]?.id ?? null;
    const previous = byId.get(id);
    if (!previous) {
      operations.push({ op: "insert", id, block, afterId });
      ordered.splice(index, 0, id);
      return;
    }
    const oldIndex = ordered.indexOf(id);
    if (oldIndex !== index) {
      operations.push({ op: "move", id, afterId });
      ordered.splice(oldIndex, 1);
      ordered.splice(index, 0, id);
    }
    const changes: Record<string, unknown> = {};
    const oldFields = Object.entries(previous);
    const newFields = Object.entries(block);
    const oldValues = Object.fromEntries(oldFields);
    const newValues = Object.fromEntries(newFields);

    for (const key of new Set([
      ...Object.keys(oldValues),
      ...Object.keys(newValues),
    ])) {
      if (key !== "id" && !equal(oldValues[key], newValues[key])) {
        changes[key] = newValues[key] ?? null;
      }
    }
    if (Object.keys(changes).length)
      operations.push({ op: "update", id, changes });
  });
  const changed = Object.fromEntries(
    Object.entries(metadata).filter(
      ([key, value]) =>
        !equal(originalMetadata[key as keyof typeof originalMetadata], value),
    ),
  );
  return {
    contentFormatVersion: contentFormatVersion || originalVersion,
    operations,
    metadata: changed,
  };
}

export class DraftSaver {
  private base: SavedDraft;
  private latest: SavedDraft | null = null;
  private loadingNewer = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private attempts = 0;
  private inFlight: Promise<boolean> | null = null;
  private listeners = new Set<() => void>();
  private dueAt = 0;
  state: SaveState;

  constructor(
    initial: SavedDraft,
    private readonly transport: DraftTransport,
    private persist: (copy: RecoveryCopy | null) => void = () => {},
  ) {
    this.base = initial;
    this.state = {
      revision: initial.revision,
      draft: documentOf(initial),
      status: "saved",
      readOnly: initial.status === "archived",
      postStatus: initial.status,
      recovery: null,
      retryAttempt: 0,
      retryExhausted: false,
    };
  }

  setPersistence(persist: (copy: RecoveryCopy | null) => void) {
    this.persist = persist;
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  snapshot = () => this.state;

  matches(draft: Draft) {
    return equal(documentOf(draft), documentOf(this.state.draft));
  }

  get dirty() {
    return !equal(documentOf(this.base), documentOf(this.state.draft));
  }

  private update(update: Partial<SaveState>) {
    this.state = { ...this.state, ...update };
    for (const listener of this.listeners) listener();
  }

  private backup() {
    this.persist(
      this.dirty ? { base: this.base, draft: this.state.draft } : null,
    );
  }

  private schedule() {
    clearTimeout(this.timer);
    this.timer = setTimeout(
      () => {
        // The acknowledged write schedules any edits that arrived while it ran.
        if (!this.inFlight) void this.flush();
      },
      Math.max(0, this.dueAt - Date.now()),
    );
  }

  edit(draft: Draft) {
    if (this.state.readOnly || equal(draft, this.state.draft)) return;
    clearTimeout(this.retryTimer);
    this.attempts = 0;
    const validationError = draftValidationError(draft);
    this.update({
      draft,
      status: this.latest ? "conflict" : "pending",
      retryAttempt: 0,
      retryExhausted: false,
      validationError,
    });
    this.backup();
    if (validationError) {
      clearTimeout(this.timer);
      return;
    }
    this.dueAt = Date.now() + 450;
    if (!this.latest) this.schedule();
  }

  offerRecovery(copy: RecoveryCopy) {
    if (equal(documentOf(this.base), documentOf(copy.draft))) {
      this.persist(null);
      return;
    }
    this.update({ status: "recovery", recovery: copy });
  }

  recover(copy: RecoveryCopy) {
    this.update({ recovery: null });
    if (this.base.revision !== copy.base.revision || this.state.readOnly) {
      this.latest = this.base;
      this.base = copy.base;
      this.update({ draft: documentOf(copy.draft), status: "conflict" });
      this.backup();
      return;
    }
    this.edit(documentOf(copy.draft));
  }

  dismissRecovery() {
    this.persist(null);
    this.update({ status: "saved", recovery: null });
  }

  private accept(saved: SavedDraft, submitted?: Draft) {
    const unchanged =
      !submitted || equal(documentOf(submitted), documentOf(this.state.draft));
    clearTimeout(this.retryTimer);
    this.attempts = 0;
    this.base = saved;
    this.latest = null;
    this.update({
      revision: saved.revision,
      draft: unchanged ? documentOf(saved) : this.state.draft,
      status: unchanged ? "saved" : "pending",
      readOnly: saved.status === "archived",
      postStatus: saved.status,
      validationError: null,
      retryAttempt: 0,
      retryExhausted: false,
    });
    this.backup();
    if (!unchanged && !this.state.readOnly) this.schedule();
  }

  private conflict(latest: SavedDraft) {
    clearTimeout(this.timer);
    clearTimeout(this.retryTimer);
    this.attempts = 0;
    this.latest = latest;
    this.update({
      status: "conflict",
      readOnly: latest.status === "archived",
      retryAttempt: 0,
      retryExhausted: false,
    });
    this.backup();
  }

  acknowledgePublication(revision: number) {
    if (revision < this.base.revision) return;
    this.base = { ...this.base, revision, status: "published" };
    this.update({ revision, postStatus: "published" });
    this.backup();
  }

  acknowledgeLifecycle(saved: SavedDraft) {
    if (saved.revision > this.base.revision) this.accept(saved);
  }

  async refresh() {
    if (this.inFlight || this.loadingNewer || this.state.recovery) return;
    try {
      const latest = await this.transport.load();
      if (
        this.inFlight ||
        this.loadingNewer ||
        this.state.recovery ||
        latest.revision <= this.base.revision
      )
        return;
      if (this.dirty) this.conflict(latest);
      else this.accept(latest);
    } catch {
      // A temporary read failure leaves the editor and its recovery copy intact.
    }
  }

  async flush(isAutoRetry = false): Promise<boolean> {
    clearTimeout(this.timer);
    clearTimeout(this.retryTimer);
    if (!isAutoRetry) {
      this.attempts = 0;
    }
    if (this.state.recovery || this.latest) return false;
    if (this.inFlight) {
      const success = await this.inFlight;
      return success && (!this.dirty || this.flush(isAutoRetry));
    }
    if (!this.dirty) {
      this.attempts = 0;
      this.update({
        status: "saved",
        retryAttempt: 0,
        retryExhausted: false,
        validationError: null,
      });
      return true;
    }
    if (this.state.readOnly) return false;
    const validationError = draftValidationError(this.state.draft);
    if (validationError) {
      this.attempts = 0;
      this.update({
        status: "pending",
        retryAttempt: 0,
        retryExhausted: false,
        validationError,
      });
      this.backup();
      return false;
    }
    return this.start(this.base.revision, "PATCH");
  }

  async loadNewer(): Promise<boolean> {
    if (!this.latest || this.inFlight || this.loadingNewer) return false;
    this.loadingNewer = true;
    try {
      const saved = await this.transport.load();
      if (!this.latest || saved.revision < this.latest.revision) return false;
      this.accept(saved);
      return true;
    } catch {
      return false;
    } finally {
      this.loadingNewer = false;
    }
  }

  keepLocal(): Promise<boolean> {
    if (
      !this.latest ||
      this.inFlight ||
      this.loadingNewer ||
      this.state.readOnly
    )
      return Promise.resolve(false);
    return this.start(this.latest.revision, "PUT");
  }

  private start(revision: number, method: SaveMethod) {
    this.inFlight = this.write(revision, method).finally(() => {
      this.inFlight = null;
    });
    return this.inFlight;
  }

  private async write(revision: number, method: SaveMethod) {
    const submitted = documentOf(this.state.draft);
    const body = method === "PUT" ? submitted : patch(this.base, submitted);
    this.update({ status: "saving" });
    try {
      const saved = await this.transport.save(revision, method, body);
      this.accept(saved, submitted);
      return true;
    } catch {
      try {
        const latest = await this.transport.load();
        if (latest.revision > revision) {
          if (equal(documentOf(latest), submitted)) {
            this.accept(latest, submitted);
            return true;
          }
          this.conflict(latest);
          return false;
        }
      } catch {
        // Preserve the last acknowledged version and local edits for retry.
      }
      this.attempts += 1;
      const canAutoRetry =
        !this.latest &&
        !this.state.readOnly &&
        !this.state.recovery &&
        this.attempts < MAX_SAVE_ATTEMPTS;

      this.update({
        status: this.latest ? "conflict" : "failed",
        retryAttempt: this.attempts,
        retryExhausted: !this.latest && this.attempts >= MAX_SAVE_ATTEMPTS,
      });
      this.backup();

      if (canAutoRetry) {
        const delay = RETRY_BACKOFF_MS[this.attempts - 1] ?? 4_000;
        clearTimeout(this.retryTimer);
        this.retryTimer = setTimeout(() => {
          if (!this.inFlight && this.dirty) void this.flush(true);
        }, delay);
      }
      return false;
    }
  }

  dispose() {
    clearTimeout(this.timer);
    clearTimeout(this.retryTimer);
  }
}

export function draftTransport(id: string): DraftTransport {
  const path = "/api/me/posts/" + id;
  async function read(response: Response): Promise<SavedDraft> {
    if (!response.ok) throw response.status;
    return (await response.json()) as SavedDraft;
  }
  return {
    load: async () => read(await fetchWithTimeout(path, { cache: "no-store" })),
    save: async (revision, method, body) =>
      read(
        await fetchWithTimeout(path + "/draft", {
          method,
          headers: {
            "content-type": "application/json",
            "If-Match": '"revision-' + revision + '"',
          },
          body: JSON.stringify(body),
        }),
      ),
  };
}
