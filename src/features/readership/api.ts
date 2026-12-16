/** Typed browser client for the same-origin readership BFF routes. */

export type Readership = { uniqueViews: number; reads: number };
type View = { track: true; start: string } | { track: false };
type Claim = { scrollPercent: number; activeSeconds: number; start: string };
export type ClaimOutcome = "done" | "renew" | "retry";

const base = (postId: string) => `/api/posts/${postId}`;

export const readershipApi = {
  async view(postId: string): Promise<View> {
    const response = await fetch(`${base(postId)}/view`, {
      method: "POST",
      credentials: "same-origin",
      keepalive: true,
    });
    // 204 is a definite "do not track" (the author, a bot, or the new-visitor cap).
    if (response.status === 204) return { track: false };
    // Anything else that failed may work on a later load, so let the caller forget the attempt.
    if (!response.ok) throw new Error(`view failed: ${response.status}`);
    return (await response.json()) as View;
  },

  /**
   * `done`: recorded, or refused for good. `renew`: the token was refused or expired, so a new
   * view is needed. `retry`: anything else, such as a network failure or a rate limit.
   */
  async read(postId: string, claim: Claim): Promise<ClaimOutcome> {
    const response = await fetch(`${base(postId)}/read`, {
      method: "POST",
      credentials: "same-origin",
      keepalive: true,
      headers: { "content-type": "application/json" },
      body: JSON.stringify(claim),
    });
    if (response.ok) return "done";
    if (response.status !== 422) return "retry";
    const reason = (await response.json().catch(() => null))?.reason;
    return reason === "token" || reason === "expired" ? "renew" : "done";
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
