import {
  quarkusFetch,
  relayResponse,
  safeError,
} from "@/shared/server/quarkus";
import { uuid } from "@/shared/server/signed-token";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ assetId: string }> },
) {
  const { assetId } = await params;
  if (!uuid.test(assetId)) return safeError(404);
  try {
    const response = await quarkusFetch(
      "/api/v1/reader/media/" + assetId + "/content",
    );
    const output = relayResponse(response, "public_get_asset");
    if (response.ok) {
      output.headers.set(
        "content-security-policy",
        "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      );
      output.headers.set("cross-origin-resource-policy", "cross-origin");
    }
    return output;
  } catch {
    return safeError(502, null, "public_get_asset");
  }
}
