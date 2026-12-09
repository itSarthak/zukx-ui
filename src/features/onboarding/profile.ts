import { fetchWithRetryToast } from "@/shared/ui/loading/retry-action";

export type AuthorProfile = {
  id: string;
  email: string;
  handle: string | null;
  firstName: string | null;
  lastName: string | null;
  referralSource?: string | null;
  intendedUseCodes: readonly number[];
  setupStep: number;
  sampleCompleted: boolean;
  bio?: string;
  visibility?: "public" | "private";
  profileImageAssetId?: string | null;
  wallCoverAssetId?: string | null;
  /** Opt-in live toasts for likes, comments and replies while writing. Off by default. */
  liveActivityToasts?: boolean;
};

export async function checkHandleAvailability(
  handle: string,
  signal?: AbortSignal,
): Promise<boolean> {
  const response = await fetchWithRetryToast(
    "/api/me/handle?" + new URLSearchParams({ handle }),
    { cache: "no-store", signal },
  );
  if (!response.ok) throw response.status;
  const data = (await response.json()) as { available: boolean };
  return data.available;
}

export async function saveProfile(path: string, method: string, body?: object) {
  const response = await fetchWithRetryToast("/api/me/" + path, {
    method,
    ...(body && {
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  });
  if (!response.ok) throw response.status;
  return (await response.json()) as AuthorProfile;
}
