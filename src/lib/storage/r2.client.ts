import crypto from "crypto";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { AllowedImageMimeType } from "../utils/upload-validator.ts";

export type MediaVisibility = "public" | "private";
export type MediaScope = "food_image" | "support_attachment" | "banner";

export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicBucket: string;
  privateBucket: string;
  publicBaseUrl: string;
  presignExpiresSeconds: number;
  signedReadExpiresSeconds: number;
}

export const R2_PUBLIC_PREFIX = "r2:public:";
export const R2_PRIVATE_PREFIX = "r2:private:";

export function getR2Config(): R2Config | null {
  const accountId = process.env.R2_ACCOUNT_ID?.trim() ?? "";
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim() ?? "";
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim() ?? "";
  const publicBucket = process.env.R2_PUBLIC_BUCKET?.trim() ?? "";
  const privateBucket = process.env.R2_PRIVATE_BUCKET?.trim() ?? "";
  const publicBaseUrl = (process.env.R2_PUBLIC_BASE_URL?.trim() ?? "").replace(/\/+$/, "");

  if (
    !accountId ||
    !accessKeyId ||
    !secretAccessKey ||
    !publicBucket ||
    !privateBucket ||
    !publicBaseUrl
  ) {
    return null;
  }

  const rawPutExp = Number(process.env.R2_PRESIGN_EXPIRES_SECONDS ?? 120);
  const rawGetExp = Number(process.env.R2_SIGNED_READ_EXPIRES_SECONDS ?? 900);

  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    publicBucket,
    privateBucket,
    publicBaseUrl,
    presignExpiresSeconds:
      Number.isFinite(rawPutExp) && rawPutExp >= 30 && rawPutExp <= 600
        ? Math.floor(rawPutExp)
        : 120,
    signedReadExpiresSeconds:
      Number.isFinite(rawGetExp) && rawGetExp >= 60 && rawGetExp <= 3600
        ? Math.floor(rawGetExp)
        : 900,
  };
}

export function isR2Configured(): boolean {
  return getR2Config() !== null;
}

let cachedClient: { key: string; client: S3Client } | null = null;

export function getR2S3Client(config?: R2Config): S3Client {
  const cfg = config ?? getR2Config();
  if (!cfg) {
    throw new Error("Cloudflare R2 غير مهيأ على الخادم.");
  }
  const cacheKey = `${cfg.accountId}:${cfg.accessKeyId}`;
  if (cachedClient && cachedClient.key === cacheKey) {
    return cachedClient.client;
  }
  const client = new S3Client({
    region: "auto",
    endpoint: `https://${cfg.accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
    },
    // Avoid adding extra checksum middleware headers that break browser/mobile direct PUTs
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  cachedClient = { key: cacheKey, client };
  return client;
}

export function mimeToExtension(mime: AllowedImageMimeType): "jpg" | "png" | "webp" {
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  return "jpg";
}

function sanitizeSegment(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 80) || "unknown";
}

export function buildR2ObjectKey(input: {
  scope: MediaScope;
  ownerId: string;
  mimeType: AllowedImageMimeType;
  uploadId?: string;
  now?: Date;
}): {
  uploadId: string;
  visibility: MediaVisibility;
  objectKey: string;
  storageRef: string;
} {
  const now = input.now ?? new Date();
  const yyyy = String(now.getUTCFullYear());
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const uploadId = input.uploadId ?? crypto.randomUUID().replace(/-/g, "");
  const ext = mimeToExtension(input.mimeType);
  const owner = sanitizeSegment(input.ownerId);

  if (input.scope === "support_attachment") {
    const objectKey = `support/${owner}/${uploadId}.${ext}`;
    return {
      uploadId,
      visibility: "private",
      objectKey,
      storageRef: `${R2_PRIVATE_PREFIX}${objectKey}`,
    };
  }

  if (input.scope === "banner") {
    const objectKey = `banners/${yyyy}/${mm}/${uploadId}.${ext}`;
    return {
      uploadId,
      visibility: "public",
      objectKey,
      storageRef: `${R2_PUBLIC_PREFIX}${objectKey}`,
    };
  }

  const objectKey = `food/${yyyy}/${mm}/${owner}/${uploadId}.${ext}`;
  return {
    uploadId,
    visibility: "public",
    objectKey,
    storageRef: `${R2_PUBLIC_PREFIX}${objectKey}`,
  };
}

export function parseR2StorageRef(
  ref: string
): { visibility: MediaVisibility; objectKey: string } | null {
  const trimmed = ref.trim();
  if (trimmed.startsWith(R2_PUBLIC_PREFIX)) {
    const objectKey = trimmed.slice(R2_PUBLIC_PREFIX.length);
    if (isSafeObjectKey(objectKey)) {
      return { visibility: "public", objectKey };
    }
  }
  if (trimmed.startsWith(R2_PRIVATE_PREFIX)) {
    const objectKey = trimmed.slice(R2_PRIVATE_PREFIX.length);
    if (isSafeObjectKey(objectKey)) {
      return { visibility: "private", objectKey };
    }
  }
  return null;
}

export function isSafeObjectKey(key: string): boolean {
  if (!key || key.length > 260) return false;
  if (key.startsWith("/") || key.includes("..") || key.includes("\\")) return false;
  return /^[a-zA-Z0-9/_\-.]+$/.test(key);
}

export function getBucketForVisibility(
  config: R2Config,
  visibility: MediaVisibility
): string {
  return visibility === "private" ? config.privateBucket : config.publicBucket;
}

export function buildPublicMediaUrl(config: R2Config, objectKey: string): string {
  return `${config.publicBaseUrl}/${objectKey.replace(/^\/+/, "")}`;
}

export async function createPresignedPutUrl(input: {
  config?: R2Config;
  visibility: MediaVisibility;
  objectKey: string;
  contentType: AllowedImageMimeType;
  contentLength: number;
  sha256Base64?: string | null;
}): Promise<{
  uploadUrl: string;
  expiresInSeconds: number;
  requiredHeaders: Record<string, string>;
}> {
  const cfg = input.config ?? getR2Config();
  if (!cfg) {
    throw new Error("Cloudflare R2 غير مهيأ على الخادم.");
  }
  const client = getR2S3Client(cfg);
  const bucket = getBucketForVisibility(cfg, input.visibility);
  const cacheControl =
    input.visibility === "private"
      ? "private, no-store"
      : "public, max-age=31536000, immutable";

  const requiredHeaders: Record<string, string> = {
    "Content-Type": input.contentType,
    "Cache-Control": cacheControl,
  };

  const commandInput: ConstructorParameters<typeof PutObjectCommand>[0] = {
    Bucket: bucket,
    Key: input.objectKey,
    ContentType: input.contentType,
    ContentLength: input.contentLength,
    CacheControl: cacheControl,
  };

  if (input.sha256Base64 && /^[A-Za-z0-9+/=]{43,44}$/.test(input.sha256Base64)) {
    commandInput.ChecksumSHA256 = input.sha256Base64;
    requiredHeaders["x-amz-checksum-sha256"] = input.sha256Base64;
  }

  const command = new PutObjectCommand(commandInput);
  const uploadUrl = await getSignedUrl(client, command, {
    expiresIn: cfg.presignExpiresSeconds,
  });

  return {
    uploadUrl,
    expiresInSeconds: cfg.presignExpiresSeconds,
    requiredHeaders,
  };
}

export async function createPresignedGetUrl(input: {
  config?: R2Config;
  visibility: MediaVisibility;
  objectKey: string;
  expiresInSeconds?: number;
}): Promise<{ url: string; expiresInSeconds: number }> {
  const cfg = input.config ?? getR2Config();
  if (!cfg) {
    throw new Error("Cloudflare R2 غير مهيأ على الخادم.");
  }
  const client = getR2S3Client(cfg);
  const bucket = getBucketForVisibility(cfg, input.visibility);
  const expiresIn = input.expiresInSeconds ?? cfg.signedReadExpiresSeconds;

  const command = new GetObjectCommand({
    Bucket: bucket,
    Key: input.objectKey,
    ResponseContentDisposition: "inline",
  });
  const url = await getSignedUrl(client, command, { expiresIn });
  return { url, expiresInSeconds: expiresIn };
}

export async function inspectUploadedR2Object(input: {
  config?: R2Config;
  visibility: MediaVisibility;
  objectKey: string;
}): Promise<{
  exists: boolean;
  contentLength: number;
  contentType: string;
  headerBytes: Uint8Array;
}> {
  const cfg = input.config ?? getR2Config();
  if (!cfg) {
    throw new Error("Cloudflare R2 غير مهيأ على الخادم.");
  }
  const client = getR2S3Client(cfg);
  const bucket = getBucketForVisibility(cfg, input.visibility);

  try {
    const head = await client.send(
      new HeadObjectCommand({ Bucket: bucket, Key: input.objectKey })
    );
    const contentLength = Number(head.ContentLength ?? 0);
    const contentType = String(head.ContentType ?? "").toLowerCase();

    if (contentLength <= 0) {
      return {
        exists: true,
        contentLength: 0,
        contentType,
        headerBytes: new Uint8Array(0),
      };
    }

    const rangeEnd = Math.min(15, contentLength - 1);
    const partial = await client.send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: input.objectKey,
        Range: `bytes=0-${rangeEnd}`,
      })
    );
    const headerBytes = partial.Body
      ? await partial.Body.transformToByteArray()
      : new Uint8Array(0);

    return {
      exists: true,
      contentLength,
      contentType,
      headerBytes,
    };
  } catch (err: unknown) {
    const status = (err as { $metadata?: { httpStatusCode?: number } })?.$metadata
      ?.httpStatusCode;
    const name = (err as { name?: string })?.name;
    if (status === 404 || name === "NotFound" || name === "NoSuchKey") {
      return {
        exists: false,
        contentLength: 0,
        contentType: "",
        headerBytes: new Uint8Array(0),
      };
    }
    throw err;
  }
}

export async function deleteR2Object(input: {
  config?: R2Config;
  visibility: MediaVisibility;
  objectKey: string;
}): Promise<boolean> {
  const cfg = input.config ?? getR2Config();
  if (!cfg) return false;
  const client = getR2S3Client(cfg);
  const bucket = getBucketForVisibility(cfg, input.visibility);
  await client.send(
    new DeleteObjectCommand({
      Bucket: bucket,
      Key: input.objectKey,
    })
  );
  return true;
}

export async function deleteR2ByStorageRef(storageRef: string): Promise<boolean> {
  const parsed = parseR2StorageRef(storageRef);
  if (!parsed) return false;
  try {
    return await deleteR2Object({
      visibility: parsed.visibility,
      objectKey: parsed.objectKey,
    });
  } catch {
    return false;
  }
}
