import crypto from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  getAdminFirestore,
  getAdminMessaging,
  verifyAdminRequest,
  verifyAdminSessionCookie,
} from "@/lib/firebase/admin";
import { runExpirationSweep } from "@/lib/services/expiration.service";
import { cleanupOrphanMediaUploads } from "@/lib/services/media-cleanup.service";

function matchesCronSecret(candidate: string | null): boolean {
  const expected = process.env.CRON_SECRET?.trim();
  if (!expected || !candidate) return false;
  const a = Buffer.from(candidate);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function isAuthorizedCronCaller(request: Request): Promise<boolean> {
  const authHeader = request.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    if (matchesCronSecret(token)) return true;
    const admin = await verifyAdminRequest(authHeader);
    if (admin) return true;
  }

  const { searchParams } = new URL(request.url);
  if (matchesCronSecret(searchParams.get("secret")?.trim() ?? null)) {
    return true;
  }

  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
  const adminFromCookie = await verifyAdminSessionCookie(sessionCookie);
  return Boolean(adminFromCookie);
}

/**
 * Spark-friendly scheduled expiration & retry-queue runner.
 * Delegates to the centralized transactional `runExpirationSweep()` service,
 * which expires items based on their actual `expiresAt` timestamps, decrements
 * bin counters atomically, prevents duplicate processing, and retries due failed jobs.
 */
async function handleExpireFood(request: Request) {
  const authorized = await isAuthorizedCronCaller(request);
  if (!authorized) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = getAdminFirestore();
  if (!db) {
    return NextResponse.json(
      { error: "Firebase Admin غير مهيأ على الخادم." },
      { status: 503 }
    );
  }

  const result = await runExpirationSweep(db, {
    messaging: getAdminMessaging(),
    respectLease: false,
  });

  // Best-effort cleanup of abandoned pending R2 uploads (never disrupts expiration)
  const mediaCleanup = await cleanupOrphanMediaUploads(db).catch(() => ({
    skipped: true,
    scanned: 0,
    deleted: 0,
    failed: 0,
  }));

  return NextResponse.json({
    ok: true,
    ...result,
    binsUpdated: result.binsDecremented,
    mediaCleanup,
  });
}

export async function GET(request: Request) {
  return handleExpireFood(request);
}

export async function POST(request: Request) {
  return handleExpireFood(request);
}
