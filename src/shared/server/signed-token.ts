import { createHmac, timingSafeEqual } from "node:crypto";

const header = Buffer.from(
  JSON.stringify({ alg: "HS256", typ: "JWT" }),
).toString("base64url");
const part = /^[A-Za-z0-9_-]+$/;
export const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function signingKey(name: string): string {
  const key = process.env[name];
  if (typeof key !== "string" || Buffer.byteLength(key) < 32) {
    throw new Error("Server signing configuration is invalid");
  }
  return key;
}

export function signToken(claims: object, key: string): string {
  const data =
    header + "." + Buffer.from(JSON.stringify(claims)).toString("base64url");
  return (
    data + "." + createHmac("sha256", key).update(data).digest("base64url")
  );
}

export function verifyToken(token: string, key: string): unknown {
  if (token.length > 4096) return null;
  const [type, payload, signature, extra] = token.split(".");
  if (
    type !== header ||
    !part.test(payload ?? "") ||
    !part.test(signature ?? "") ||
    extra !== undefined
  ) {
    return null;
  }
  const expected = createHmac("sha256", key)
    .update(type + "." + payload)
    .digest();
  const actual = Buffer.from(signature, "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(expected, actual))
    return null;
  try {
    return JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}
