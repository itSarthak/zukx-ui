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
};

export async function saveProfile(path: string, method: string, body?: object) {
  const response = await fetch("/api/me/" + path, {
    method,
    ...(body && {
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  });
  if (!response.ok) throw response.status;
  return (await response.json()) as AuthorProfile;
}
