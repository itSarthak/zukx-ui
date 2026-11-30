import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { readSessionValue, sessionCookie } from "./session";
import { quarkusFetch } from "@/shared/server/quarkus";
import type { AuthorProfile } from "@/features/onboarding/profile";

export async function currentAuthor(): Promise<AuthorProfile | null> {
  const value = (await cookies()).get(sessionCookie)?.value;
  const authorId = value && readSessionValue(value);
  if (!authorId) redirect("/");
  try {
    const response = await quarkusFetch("/api/v1/me", { authorId });
    if (response.status === 401 || response.status === 404) return null;
    if (!response.ok) throw new Error("Profile request failed");
    return await response.json();
  } catch {
    return null;
  }
}
