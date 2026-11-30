import { readRequestSession } from "@/features/auth/session";
import {
  quarkusFetch,
  relayResponse,
  safeError,
} from "@/shared/server/quarkus";
import { uuid } from "@/shared/server/signed-token";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ assetId: string }> },
) {
  const { assetId } = await params;
  if (!uuid.test(assetId)) return safeError(404);
  const operation = "owner_get_asset";
  try {
    const authorId = readRequestSession(request);
    if (!authorId) return safeError(401);
    const response = await quarkusFetch(
      "/api/v1/me/assets/" + assetId + "/content",
      { authorId },
    );
    const output = relayResponse(response, operation);
    if (response.ok) {
      output.headers.set(
        "content-security-policy",
        "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      );
      output.headers.set("cross-origin-resource-policy", "same-origin");
    }
    return output;
  } catch {
    return safeError(502, null, operation);
  }
}
