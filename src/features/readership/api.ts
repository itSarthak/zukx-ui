/** Typed browser client for the same-origin readership BFF routes. */

export type Readership = {
  uniqueViews: number;
  /** Present only for the article's author. */
  reads?: number | null;
};

export type Progress = { scrollPercent: number; activeSeconds: number };

/** `read` is true once the article counts as read for this visitor, so reporting can stop. */
export type ProgressResult = { read: boolean };

const base = (postId: string) => `/api/posts/${postId}`;

export const readershipApi = {
  async view(postId: string): Promise<void> {
    await fetch(`${base(postId)}/view`, {
      method: "POST",
      credentials: "same-origin",
      keepalive: true,
    });
  },

  /** `beacon` is for page exit, where a normal request may be cancelled. */
  async progress(
    postId: string,
    progress: Progress,
    beacon = false,
  ): Promise<ProgressResult | null> {
    const url = `${base(postId)}/read-progress`;
    const body = JSON.stringify(progress);
    if (beacon && typeof navigator.sendBeacon === "function") {
      if (
        navigator.sendBeacon(
          url,
          new Blob([body], { type: "application/json" }),
        )
      )
        return null;
    }
    const response = await fetch(url, {
      method: "POST",
      credentials: "same-origin",
      keepalive: true,
      headers: { "content-type": "application/json" },
      body,
    });
    if (!response.ok) return null;
    return (await response.json().catch(() => null)) as ProgressResult | null;
  },

  async counts(postId: string, signal?: AbortSignal): Promise<Readership> {
    const response = await fetch(`${base(postId)}/readership`, {
      credentials: "same-origin",
      signal,
    });
    if (!response.ok) throw new Error("Readership could not be loaded.");
    return (await response.json()) as Readership;
  },
};
