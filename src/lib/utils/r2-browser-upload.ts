"use client";

import { adminFetch } from "./admin-fetch";

export interface AdminUploadedImage {
  uploadId: string;
  imageUrl: string;
  imagePath: string;
}

const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_BANNER_BYTES = 3 * 1024 * 1024;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Uploads an Admin image directly to Cloudflare R2 via Presigned PUT URL
 * and runs server-side post-upload magic-byte verification.
 */
export async function uploadAdminBannerToR2(
  file: File
): Promise<AdminUploadedImage> {
  if (!file || file.size <= 0) {
    throw new Error("الملف المختار فارغ أو تالف.");
  }
  if (file.size > MAX_BANNER_BYTES) {
    throw new Error("حجم الصورة يتجاوز الحد الأقصى المسموح به (3 ميجابايت).");
  }
  const contentType = file.type.toLowerCase();
  if (!ALLOWED_MIME.has(contentType)) {
    throw new Error("يُسمح فقط بصور JPEG و PNG و WebP.");
  }

  const headerSlice = await file.slice(0, 16).arrayBuffer();
  const magicBytesBase64 = bytesToBase64(new Uint8Array(headerSlice));

  const presign = await adminFetch<{
    ok: boolean;
    uploadId: string;
    uploadUrl: string;
    requiredHeaders: Record<string, string>;
  }>("/api/admin/media/presign", {
    method: "POST",
    body: JSON.stringify({
      scope: "banner",
      contentType,
      contentLength: file.size,
      magicBytesBase64,
    }),
  });

  const putRes = await fetch(presign.uploadUrl, {
    method: "PUT",
    headers: presign.requiredHeaders,
    body: file,
  });

  if (!putRes.ok) {
    throw new Error(`فشل رفع الصورة إلى التخزين السحابي (${putRes.status}).`);
  }

  const confirmed = await adminFetch<{
    ok: boolean;
    uploadId: string;
    imageUrl: string;
    imagePath: string;
  }>("/api/admin/media/confirm", {
    method: "POST",
    body: JSON.stringify({ uploadId: presign.uploadId }),
  });

  return {
    uploadId: confirmed.uploadId,
    imageUrl: confirmed.imageUrl,
    imagePath: confirmed.imagePath,
  };
}

const signedReadCache = new Map<string, { url: string; expiresAtMs: number }>();

/**
 * Resolves a `r2:private:...` reference into a short-lived Presigned GET URL
 * for Admin preview (cached in memory for ~12 minutes).
 */
export async function resolveAdminPrivateMediaUrl(
  storageRef: string
): Promise<string> {
  if (!storageRef.startsWith("r2:private:")) {
    return storageRef;
  }

  const cached = signedReadCache.get(storageRef);
  if (cached && cached.expiresAtMs > Date.now() + 30_000) {
    return cached.url;
  }

  const data = await adminFetch<{
    ok: boolean;
    url: string;
    expiresInSeconds: number;
  }>(`/api/admin/media/signed-read?ref=${encodeURIComponent(storageRef)}`, {
    method: "GET",
  });

  const ttlMs = Math.max(60, (data.expiresInSeconds || 900) - 120) * 1000;
  signedReadCache.set(storageRef, {
    url: data.url,
    expiresAtMs: Date.now() + ttlMs,
  });

  return data.url;
}
