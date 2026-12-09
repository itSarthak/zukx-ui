import { readRequestSession } from "@/features/auth/session";
import { quarkusFetch, safeError } from "@/shared/server/quarkus";

export const dynamic = "force-dynamic";

const headers = { "cache-control": "no-store" };

/** Who is reading? Display name and avatar tone only, never the email. */
export async function GET(request: Request) {
  const account = readRequestSession(request);
  if (!account) return Response.json({ viewer: null }, { headers });

  try {
    const response = await quarkusFetch("/api/v1/me/viewer", {
      authorId: account,
    });
    if (!response.ok) {
      if (response.status !== 404) {
        safeError(
          response.status,
          response.headers.get("x-correlation-id"),
          "engagement_viewer",
        );
      }
      return Response.json({ viewer: null }, { headers });
    }
    const { displayName, avatarTone } = await response.json();
    return Response.json(
      { viewer: { displayName: String(displayName), avatarTone } },
      { headers },
    );
  } catch {
    safeError(502, null, "engagement_viewer");
    return Response.json({ viewer: null }, { headers });
  }
}
