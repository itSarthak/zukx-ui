import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { readSessionValue, sessionCookie } from "./session";
import { quarkusRead } from "@/shared/server/quarkus";
import type { AuthorProfile } from "@/features/onboarding/profile";

export async function currentAuthor(): Promise<AuthorProfile | null> {
  const value = (await cookies()).get(sessionCookie)?.value;
  const authorId = value && readSessionValue(value);
  if (!authorId) redirect("/login");
  const { data } = await quarkusRead<AuthorProfile>(
    "/api/v1/me",
    authorId,
    "current_author",
  );
  return data;
}
