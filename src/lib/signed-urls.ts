import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getUploadsDir } from "./db";

const MEDIA_SECRET =
  process.env.CERCADETI_MEDIA_SECRET || "cercadeti-media-signing-secret-2026";
const DEFAULT_TTL_SECONDS = 60 * 10; // 10 minutes (within 5–15 min spec)

export function createSignedPhotoUrl(params: {
  photoId: string;
  viewerUserId: string;
  ttlSeconds?: number;
}): string {
  const exp = Math.floor(Date.now() / 1000) + (params.ttlSeconds ?? DEFAULT_TTL_SECONDS);
  const payload = `${params.photoId}:${params.viewerUserId}:${exp}`;
  const sig = crypto
    .createHmac("sha256", MEDIA_SECRET)
    .update(payload)
    .digest("base64url");

  const search = new URLSearchParams({
    uid: params.viewerUserId,
    exp: String(exp),
    sig,
  });

  return `/api/v1/media/${encodeURIComponent(params.photoId)}?${search.toString()}`;
}

export function verifySignedPhotoParams(params: {
  photoId: string;
  viewerUserId: string;
  exp: number;
  sig: string;
}): boolean {
  if (!Number.isFinite(params.exp) || params.exp < Math.floor(Date.now() / 1000)) {
    return false;
  }
  const payload = `${params.photoId}:${params.viewerUserId}:${params.exp}`;
  const expected = crypto
    .createHmac("sha256", MEDIA_SECRET)
    .update(payload)
    .digest("base64url");

  const a = Buffer.from(params.sig);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const ALLOWED_MIME_EXTENSIONS: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
};

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB

export function savePrivateUploadedImage(params: {
  buffer: Buffer;
  mimeType: string;
}): { storagePath: string; mimeType: string } {
  const ext = ALLOWED_MIME_EXTENSIONS[params.mimeType];
  if (!ext) {
    throw new Error("Tipo de imagen no permitido. Usa JPG, PNG, WebP o GIF.");
  }
  if (params.buffer.byteLength === 0 || params.buffer.byteLength > MAX_PHOTO_BYTES) {
    throw new Error("La imagen excede el límite máximo permitido de 5 MB.");
  }

  const filename = `${Date.now()}-${crypto.randomBytes(12).toString("hex")}${ext}`;
  const dest = path.join(getUploadsDir(), filename);
  fs.writeFileSync(dest, params.buffer);

  return { storagePath: filename, mimeType: params.mimeType };
}

export function readPrivatePhotoFile(storagePath: string): Buffer | null {
  // Prevent path traversal strictly
  const safeBase = path.basename(storagePath);
  if (safeBase !== storagePath) return null;
  const fullPath = path.join(getUploadsDir(), safeBase);
  if (!fs.existsSync(fullPath)) return null;
  return fs.readFileSync(fullPath);
}
