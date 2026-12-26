import { unstable_cache } from "next/cache";
import { getAdminFirestore } from "@/lib/firebase/admin";

export interface PublicMobileRelease {
  latestVersion: string;
  latestBuildNumber: number;
  apkUrl: string;
  apkSizeBytes: number;
  apkSizeLabel: string;
  releaseNotesAr: string;
  updatedAtIso: string | null;
  downloadCount: number;
  available: true;
}

export interface UnavailableMobileRelease {
  latestVersion: null;
  latestBuildNumber: null;
  apkUrl: null;
  apkSizeBytes: null;
  apkSizeLabel: null;
  releaseNotesAr: null;
  updatedAtIso: null;
  downloadCount: 0;
  available: false;
}

export type MobileReleaseInfo = PublicMobileRelease | UnavailableMobileRelease;

export const MOBILE_RELEASE_CACHE_TAG = "mobile-release";

function formatBytesToMb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  const mb = bytes / 1048576;
  return `${mb.toFixed(1)} MB`;
}

function isTrustedApkUrl(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== "string") return false;
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return false;
  }

  if (parsed.protocol !== "https:") return false;

  const hostname = parsed.hostname.toLowerCase();
  const configuredR2Base = process.env.R2_PUBLIC_BASE_URL?.trim();
  if (configuredR2Base) {
    try {
      const r2Host = new URL(configuredR2Base).hostname.toLowerCase();
      if (hostname === r2Host) return true;
    } catch {
      // Ignore malformed env var
    }
  }

  return (
    hostname === "firebasestorage.googleapis.com" ||
    hostname === "storage.googleapis.com" ||
    hostname.endsWith(".r2.dev") ||
    hostname.endsWith(".r2.cloudflarestorage.com")
  );
}

function toIsoDate(value: unknown): string | null {
  if (!value) return null;
  if (typeof value === "string") {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  if (typeof value === "object" && value !== null) {
    const maybeTimestamp = value as { toDate?: () => Date; _seconds?: number };
    if (typeof maybeTimestamp.toDate === "function") {
      const d = maybeTimestamp.toDate();
      return Number.isNaN(d.getTime()) ? null : d.toISOString();
    }
    if (typeof maybeTimestamp._seconds === "number") {
      return new Date(maybeTimestamp._seconds * 1000).toISOString();
    }
  }
  return null;
}

const EMPTY_RELEASE: UnavailableMobileRelease = {
  latestVersion: null,
  latestBuildNumber: null,
  apkUrl: null,
  apkSizeBytes: null,
  apkSizeLabel: null,
  releaseNotesAr: null,
  updatedAtIso: null,
  downloadCount: 0,
  available: false,
};

async function fetchLatestMobileReleaseUncached(): Promise<MobileReleaseInfo> {
  const db = getAdminFirestore();
  if (!db) return EMPTY_RELEASE;

  try {
    const snap = await db.collection("app_settings").doc("mobile_release").get();
    if (!snap.exists) return EMPTY_RELEASE;

    const data = snap.data() ?? {};
    const rawUrl = typeof data.apkUrl === "string" ? data.apkUrl.trim() : "";
    if (!isTrustedApkUrl(rawUrl)) return EMPTY_RELEASE;

    const latestVersion =
      typeof data.latestVersion === "string" && data.latestVersion.trim()
        ? data.latestVersion.trim()
        : "1.0.0";
    const latestBuildNumber =
      typeof data.latestBuildNumber === "number" &&
      Number.isFinite(data.latestBuildNumber) &&
      data.latestBuildNumber > 0
        ? Math.round(data.latestBuildNumber)
        : 1;
    const apkSizeBytes =
      typeof data.apkSizeBytes === "number" &&
      Number.isFinite(data.apkSizeBytes) &&
      data.apkSizeBytes > 0
        ? Math.round(data.apkSizeBytes)
        : 0;
    const releaseNotesAr =
      typeof data.releaseNotesAr === "string" && data.releaseNotesAr.trim()
        ? data.releaseNotesAr.trim().slice(0, 600)
        : "تحسينات وميزات جديدة لتطبيق إطعام.";
    const downloadCount =
      typeof data.downloadCount === "number" &&
      Number.isFinite(data.downloadCount) &&
      data.downloadCount > 0
        ? Math.floor(data.downloadCount)
        : 0;

    return {
      latestVersion,
      latestBuildNumber,
      apkUrl: rawUrl,
      apkSizeBytes,
      apkSizeLabel: formatBytesToMb(apkSizeBytes),
      releaseNotesAr,
      updatedAtIso: toIsoDate(data.updatedAt),
      downloadCount,
      available: true,
    };
  } catch (err) {
    console.error("[mobile-release] Failed to load latest release:", err);
    return EMPTY_RELEASE;
  }
}

export const getLatestMobileRelease = unstable_cache(
  fetchLatestMobileReleaseUncached,
  ["etaam-latest-mobile-release"],
  {
    revalidate: 300,
    tags: [MOBILE_RELEASE_CACHE_TAG],
  }
);
