import { issueSession, sessionCookie } from "@/features/auth/session";

export const authorFixture = {
  id: "ba6036ee-a23d-4409-8d0c-ac5806e8365f",
  email: "author@example.test",
  handle: "fixture-author",
  firstName: "Fixture",
  lastName: "Author",
  intendedUseCodes: [],
  setupStep: 5,
  sampleCompleted: true,
  visibility: "public",
} as const;

export const mediaFixture = {
  id: "fd360d1d-4903-4d2a-9874-b1252c283c83",
  mimeType: "image/png",
  path: "/media/fd360d1d-4903-4d2a-9874-b1252c283c83",
} as const;

export const postFixture = {
  id: "4d7c386b-809c-440b-b3e4-b45b793d50ae",
  revision: 1,
  title: "",
  blocks: [
    { id: "8bab0196-370e-4d2c-8ee9-304c11e96b02", type: "text", text: "" },
  ],
  contentFormatVersion: 1,
} as const;

export const publicationFixture = {
  postId: postFixture.id,
  slug: "fixture-post",
  title: "Fixture post",
  description: "Fixture description",
  summary: "Fixture excerpt",
  firstPublishedAt: "2026-11-30T00:00:00Z",
  coverAssetId: mediaFixture.id,
} as const;

export function ownerCookie(authorId: string = authorFixture.id): string {
  return sessionCookie + "=" + issueSession(authorId);
}
