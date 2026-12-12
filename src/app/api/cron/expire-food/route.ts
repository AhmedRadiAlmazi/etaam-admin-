import crypto from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import {
  ADMIN_SESSION_COOKIE,
  getAdminFirestore,
  verifyAdminRequest,
  verifyAdminSessionCookie,
} from "@/lib/firebase/admin";

const PAGE_SIZE = 200;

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
 * Spark-friendly replacement for the `expireFoodItems` scheduled Cloud Function.
 * Invoked by Vercel Cron (daily on Hobby plan) or a free external cron service
 * (e.g., cron-job.org every 15 minutes) using `Authorization: Bearer <CRON_SECRET>`.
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

  const now = Timestamp.now();
  const settingsSnap = await db.collection("app_settings").doc("global").get();
  const rawMaxPending = settingsSnap.data()?.maxPendingDepositMinutes;
  const maxPendingMinutes =
    typeof rawMaxPending === "number" &&
    Number.isFinite(rawMaxPending) &&
    rawMaxPending > 0
      ? rawMaxPending
      : 60;

  const pendingCutoff = Timestamp.fromMillis(
    now.toMillis() - maxPendingMinutes * 60 * 1000
  );

  let expiredAvailable = 0;
  let expiredPending = 0;
  const binDecrements = new Map<string, number>();

  // 1. Expire available items past expiresAt and track per-bin count decrements
  const availableQuery = db
    .collection("food_items")
    .where("status", "==", "available")
    .where("expiresAt", "<=", now);

  while (true) {
    const snap = await availableQuery.limit(PAGE_SIZE).get();
    if (snap.empty) break;

    const batch = db.batch();
    for (const doc of snap.docs) {
      const data = doc.data();
      const binId = typeof data.binId === "string" ? data.binId : "";
      if (binId && data.binCountSynced !== "expired") {
        binDecrements.set(binId, (binDecrements.get(binId) ?? 0) + 1);
      }
      batch.update(doc.ref, {
        status: "expired",
        binCountSynced: "expired",
        updatedAt: FieldValue.serverTimestamp(),
      });
    }
    await batch.commit();
    expiredAvailable += snap.size;

    if (snap.size < PAGE_SIZE) break;
  }

  // 2. Apply aggregated bin availableFoodCount decrements
  let binsUpdated = 0;
  await Promise.all(
    Array.from(binDecrements.entries()).map(async ([binId, count]) => {
      try {
        await db
          .collection("bins")
          .doc(binId)
          .update({
            availableFoodCount: FieldValue.increment(-count),
            updatedAt: FieldValue.serverTimestamp(),
          });
        binsUpdated += 1;
      } catch (err: unknown) {
        const code = (err as { code?: number | string })?.code;
        if (code !== 5 && code !== "not-found") {
          console.warn("Failed to decrement bin count on expiry:", {
            binId,
            count,
            err,
          });
        }
      }
    })
  );

  // 3. Expire abandoned pending_deposit items
  const pendingQuery = db
    .collection("food_items")
    .where("status", "==", "pending_deposit")
    .where("publishedAt", "<=", pendingCutoff);

  while (true) {
    const snap = await pendingQuery.limit(PAGE_SIZE).get();
    if (snap.empty) break;

    const batch = db.batch();
    for (const doc of snap.docs) {
      batch.update(doc.ref, {
        status: "expired",
        updatedAt: FieldValue.serverTimestamp(),
      });
    }
    await batch.commit();
    expiredPending += snap.size;

    if (snap.size < PAGE_SIZE) break;
  }

  return NextResponse.json({
    ok: true,
    expiredAvailable,
    expiredPending,
    totalExpired: expiredAvailable + expiredPending,
    binsUpdated,
  });
}

export async function GET(request: Request) {
  return handleExpireFood(request);
}

export async function POST(request: Request) {
  return handleExpireFood(request);
}
