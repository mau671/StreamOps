import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { env } from "../env.js";

const PREFIX = "enc:v1:";
const IV_LENGTH = 12;
const TAG_LENGTH = 16;

function getKey() {
  return createHash("sha256").update(env.APP_ENCRYPTION_KEY).digest();
}

export function isEncryptedValue(value: string) {
  return value.startsWith(PREFIX);
}

export function encryptAtRest(plain: string) {
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv("aes-256-gcm", getKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  const payload = Buffer.concat([iv, tag, encrypted]).toString("base64url");
  return `${PREFIX}${payload}`;
}

export function decryptAtRest(cipherText: string) {
  if (!isEncryptedValue(cipherText)) {
    return cipherText;
  }

  const payload = Buffer.from(cipherText.slice(PREFIX.length), "base64url");
  const iv = payload.subarray(0, IV_LENGTH);
  const tag = payload.subarray(IV_LENGTH, IV_LENGTH + TAG_LENGTH);
  const encrypted = payload.subarray(IV_LENGTH + TAG_LENGTH);
  const decipher = createDecipheriv("aes-256-gcm", getKey(), iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return decrypted.toString("utf8");
}

export function decryptAtRestIfNeeded(value: string | null | undefined) {
  if (!value) {
    return value ?? null;
  }

  return decryptAtRest(value);
}
