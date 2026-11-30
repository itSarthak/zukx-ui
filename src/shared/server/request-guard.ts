export function sameOriginMutation(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;

  try {
    const expected = new URL(process.env.ZUKX_APP_ORIGIN ?? request.url).origin;
    return (
      origin === expected &&
      request.headers.get("sec-fetch-site") !== "cross-site"
    );
  } catch {
    return false;
  }
}
