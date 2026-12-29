// Encryption for files and re-copyable links, and random link tokens. Keys are derived from
// AQDI_DATA_KEY, or from BETTER_AUTH_SECRET when that isn't set. Changing the secret makes stored
// files unreadable, so set AQDI_DATA_KEY to the old value before ever rotating BETTER_AUTH_SECRET.
import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, timingSafeEqual } from "node:crypto";

function key(purpose: string) {
  const secret = process.env.AQDI_DATA_KEY || process.env.BETTER_AUTH_SECRET;
  if (!secret && process.env.NODE_ENV === "production" && !process.env.AQDI_LOCAL_DB) throw new Error("BETTER_AUTH_SECRET is not set.");
  return Buffer.from(hkdfSync("sha256", secret || "aqdi-local-development", "aqdi", purpose, 32));
}

// Layout: 12-byte nonce, 16-byte tag, then the ciphertext (AES-256-GCM).
export function encrypt(data: Uint8Array): Buffer {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key("data"), iv);
  const body = Buffer.concat([cipher.update(data), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]);
}

export function decrypt(stored: Uint8Array): Buffer {
  const b = Buffer.from(stored);
  const decipher = createDecipheriv("aes-256-gcm", key("data"), b.subarray(0, 12));
  decipher.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([decipher.update(b.subarray(28)), decipher.final()]);
}

export const encryptText = (s: string) => encrypt(Buffer.from(s, "utf8")).toString("base64");
export const decryptText = (s: string) => decrypt(Buffer.from(s, "base64")).toString("utf8");

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
export function newToken() {
  const token = randomBytes(24).toString("base64url");
  return { token, hash: hashToken(token), enc: encryptText(token) };
}

// Signed values for the tenant page's cookie.
export const sign = (value: string) => `${value}.${createHmac("sha256", key("cookie")).update(value).digest("base64url")}`;
export function unsign(signed: string | undefined) {
  if (!signed) return null;
  const value = signed.slice(0, signed.lastIndexOf("."));
  const a = Buffer.from(signed);
  const b = Buffer.from(sign(value));
  return a.length === b.length && timingSafeEqual(a, b) ? value : null;
}
