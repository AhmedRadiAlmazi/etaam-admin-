import { FieldValue, Timestamp } from "firebase-admin/firestore";
import type { Messaging } from "firebase-admin/messaging";
import { retryNotificationJob } from "./notification-delivery.service.ts";

const MAX_ITEMS_PER_SWEEP = 100;
const SWEEP_LEASE_MS = 60_000; // 60 seconds lease to prevent overlapping sweeps

export interface ExpireItemResult {
  foodItemId: string;
  expired: boolean;
  alreadyProcessed: boolean;
  binDecremented: boolean;
  previousStatus?: string;
}

export interface ExpirationSweepResult {
  ran: boolean;
  skippedDueToLease: boolean;
  expiredAvailable: number;
  expiredPending: number;
  totalExpired: number;
  binsDecremented: number;
  retriedJobs: number;
  retriedSucceeded: number;
  failedCount: number;
}

function toDateSafe(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof (value as { toDate?: () => Date }).toDate === "function") {
    return (value as { toDate: () => Date }).toDate();
  }
  if (typeof value === "string") {
    const parsed = new Date(value);
    return Number.isFinite(parsed.getTime()) ? parsed : null;
  }
  return null;
}

/**
 * Atomically expires a single food item and decrements its bin's `availableFoodCount`
 * inside ONE Firestore transaction.
 *
 * Concurrency & idempotency guarantees:
 * - If two background processes run simultaneously on the same item, Firestore's
 *   optimistic transaction guarantees only ONE transitions the status & decrements
 *   the bin counter; the second sees `status === "expired"` / `expirationProcessedAt`
 *   and exits cleanly without modifying the bin counter.
 */
export async function expireFoodItemTransactionally(
  db: FirebaseFirestore.Firestore,
  foodItemId: string,
  options: {
    now?: Date;
    pendingCutoff?: Date;
    force?: boolean;
  } = {}
): Promise<ExpireItemResult> {
  const now = options.now ?? new Date();
  const pendingCutoff =
    options.pendingCutoff ?? new Date(now.getTime() - 60 * 60_000);
  const foodRef = db.collection("food_items").doc(foodItemId);

  let expired = false;
  let alreadyProcessed = false;
  let binDecremented = false;
  let previousStatus: string | undefined;

  await db.runTransaction(async (tx) => {
    const foodSnap = await tx.get(foodRef);
    if (!foodSnap.exists) {
      alreadyProcessed = true;
      return;
    }

    const data = foodSnap.data() ?? {};
    const status = String(data.status ?? "");
    previousStatus = status;

    // Idempotency guard: already expired, claimed, deleted, or processed
    if (
      status !== "available" &&
      status !== "pending_deposit"
    ) {
      alreadyProcessed = true;
      return;
    }
    if (data.expirationProcessedAt) {
      alreadyProcessed = true;
      return;
    }

    if (!options.force) {
      if (status === "available") {
        const expiresAt = toDateSafe(data.expiresAt);
        if (!expiresAt || expiresAt.getTime() > now.getTime()) {
          return;
        }
      } else if (status === "pending_deposit") {
        const publishedAt = toDateSafe(data.publishedAt) ?? toDateSafe(data.createdAt);
        const expiresAt = toDateSafe(data.expiresAt);
        const isPastPending =
          publishedAt !== null && publishedAt.getTime() <= pendingCutoff.getTime();
        const isPastExpiry =
          expiresAt !== null && expiresAt.getTime() <= now.getTime();
        if (!isPastPending && !isPastExpiry) {
          return;
        }
      }
    }

    const binId = typeof data.binId === "string" ? data.binId.trim() : "";
    const shouldDecrementBin =
      status === "available" &&
      binId.length > 0 &&
      !binId.includes("/") &&
      data.binCountSynced !== "expired";

    let binRef: FirebaseFirestore.DocumentReference | null = null;
    let currentBinCount = 0;

    if (shouldDecrementBin) {
      binRef = db.collection("bins").doc(binId);
      const binSnap = await tx.get(binRef);
      if (binSnap.exists) {
        currentBinCount = Number(binSnap.data()?.availableFoodCount ?? 0);
      } else {
        binRef = null;
      }
    }

    const serverNow = FieldValue.serverTimestamp();
    tx.update(foodRef, {
      status: "expired",
      expiredAt: Timestamp.fromDate(now),
      expirationProcessedAt: serverNow,
      binCountSynced: "expired",
      updatedAt: serverNow,
    });
    expired = true;

    if (binRef) {
      tx.update(binRef, {
        availableFoodCount: Math.max(0, currentBinCount - 1),
        updatedAt: serverNow,
      });
      binDecremented = true;
    }
  });

  return {
    foodItemId,
    expired,
    alreadyProcessed,
    binDecremented,
    previousStatus,
  };
}

/**
 * Records a failed expiration item in `background_jobs` so it can be inspected
 * and retried automatically or by an admin.
 */
async function recordFailedExpirationJob(
  db: FirebaseFirestore.Firestore,
  foodItemId: string,
  error: unknown
): Promise<void> {
  const jobId = `expire_${foodItemId}`;
  const jobRef = db.collection("background_jobs").doc(jobId);
  const existing = await jobRef.get().catch(() => null);
  const prevAttempts = Number(existing?.data()?.attempts ?? 0) || 0;
  const nextAttempts = prevAttempts + 1;
  const errorMsg =
    error instanceof Error ? error.message : String(error ?? "Unknown error");

  await jobRef
    .set(
      {
        type: "expiration",
        dedupeKey: `expire_${foodItemId}`,
        status: "failed",
        attempts: nextAttempts,
        maxAttempts: 5,
        lastError: errorMsg.slice(0, 500),
        foodItemId,
        binId: null,
        summary: `فشل إنهاء صلاحية الوجبة (${foodItemId})`,
        payload: { foodItemId },
        nextRetryAt:
          nextAttempts < 5
            ? Timestamp.fromMillis(Date.now() + Math.min(30, nextAttempts * 2) * 60_000)
            : null,
        ...(existing?.exists ? {} : { createdAt: FieldValue.serverTimestamp() }),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    )
    .catch(() => null);
}

/**
 * Acquires a lightweight distributed lease in `system_locks/expiration_sweep`
 * so concurrent requests do not run overlapping sweeps.
 */
async function acquireSweepLease(
  db: FirebaseFirestore.Firestore,
  nowMs: number
): Promise<boolean> {
  const lockRef = db.collection("system_locks").doc("expiration_sweep");
  let acquired = false;

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(lockRef);
    const lockedUntil = toDateSafe(snap.data()?.lockedUntil);
    if (lockedUntil && lockedUntil.getTime() > nowMs) {
      return;
    }
    tx.set(
      lockRef,
      {
        lockedUntil: Timestamp.fromMillis(nowMs + SWEEP_LEASE_MS),
        lastRunAt: Timestamp.fromMillis(nowMs),
      },
      { merge: true }
    );
    acquired = true;
  });

  return acquired;
}

/**
 * Runs a bounded, concurrency-safe expiration sweep + due retry queue processor.
 */
export async function runExpirationSweep(
  db: FirebaseFirestore.Firestore,
  options: {
    messaging?: Pick<Messaging, "send"> | null;
    now?: Date;
    respectLease?: boolean;
    maxItems?: number;
  } = {}
): Promise<ExpirationSweepResult> {
  const now = options.now ?? new Date();
  const nowTs = Timestamp.fromDate(now);
  const maxItems = options.maxItems ?? MAX_ITEMS_PER_SWEEP;

  if (options.respectLease) {
    const gotLease = await acquireSweepLease(db, now.getTime()).catch(() => false);
    if (!gotLease) {
      return {
        ran: false,
        skippedDueToLease: true,
        expiredAvailable: 0,
        expiredPending: 0,
        totalExpired: 0,
        binsDecremented: 0,
        retriedJobs: 0,
        retriedSucceeded: 0,
        failedCount: 0,
      };
    }
  }

  const settingsSnap = await db.collection("app_settings").doc("global").get();
  const rawMaxPending = settingsSnap.data()?.maxPendingDepositMinutes;
  const maxPendingMinutes =
    typeof rawMaxPending === "number" &&
    Number.isFinite(rawMaxPending) &&
    rawMaxPending > 0
      ? rawMaxPending
      : 60;

  const pendingCutoff = new Date(now.getTime() - maxPendingMinutes * 60_000);
  const pendingCutoffTs = Timestamp.fromDate(pendingCutoff);

  let expiredAvailable = 0;
  let expiredPending = 0;
  let binsDecremented = 0;
  let failedCount = 0;

  // 1. Expire due `available` items whose actual `expiresAt <= now`
  const availableSnap = await db
    .collection("food_items")
    .where("status", "==", "available")
    .where("expiresAt", "<=", nowTs)
    .limit(maxItems)
    .get();

  for (const doc of availableSnap.docs) {
    try {
      const res = await expireFoodItemTransactionally(db, doc.id, {
        now,
        pendingCutoff,
      });
      if (res.expired) {
        expiredAvailable += 1;
        if (res.binDecremented) binsDecremented += 1;
      }
    } catch (err) {
      failedCount += 1;
      await recordFailedExpirationJob(db, doc.id, err);
    }
  }

  // 2. Expire abandoned `pending_deposit` items past `maxPendingDepositMinutes`
  const pendingSnap = await db
    .collection("food_items")
    .where("status", "==", "pending_deposit")
    .where("publishedAt", "<=", pendingCutoffTs)
    .limit(maxItems)
    .get();

  for (const doc of pendingSnap.docs) {
    try {
      const res = await expireFoodItemTransactionally(db, doc.id, {
        now,
        pendingCutoff,
      });
      if (res.expired) {
        expiredPending += 1;
      }
    } catch (err) {
      failedCount += 1;
      await recordFailedExpirationJob(db, doc.id, err);
    }
  }

  // 3. Process due retry jobs from `background_jobs`
  let retriedJobs = 0;
  let retriedSucceeded = 0;
  try {
    const failedJobsSnap = await db
      .collection("background_jobs")
      .where("status", "==", "failed")
      .limit(25)
      .get();

    for (const jobDoc of failedJobsSnap.docs) {
      const j = jobDoc.data();
      const attempts = Number(j.attempts ?? 0);
      const maxAttempts = Number(j.maxAttempts ?? 5);
      if (attempts >= maxAttempts) continue;

      const nextRetry = toDateSafe(j.nextRetryAt);
      if (nextRetry && nextRetry.getTime() > now.getTime()) continue;

      retriedJobs += 1;
      const ok = await retryBackgroundJob(
        db,
        options.messaging ?? null,
        jobDoc.id
      );
      if (ok) retriedSucceeded += 1;
    }
  } catch {
    // Non-fatal: keep sweep response clean
  }

  // Update sweep metadata
  await db
    .collection("system_locks")
    .doc("expiration_sweep")
    .set(
      {
        lastRunAt: nowTs,
        lastExpiredCount: expiredAvailable + expiredPending,
      },
      { merge: true }
    )
    .catch(() => null);

  return {
    ran: true,
    skippedDueToLease: false,
    expiredAvailable,
    expiredPending,
    totalExpired: expiredAvailable + expiredPending,
    binsDecremented,
    retriedJobs,
    retriedSucceeded,
    failedCount,
  };
}

/**
 * Retries a specific failed job (either `notification` or `expiration`).
 */
export async function retryBackgroundJob(
  db: FirebaseFirestore.Firestore,
  messaging: Pick<Messaging, "send"> | null,
  jobId: string
): Promise<boolean> {
  const jobRef = db.collection("background_jobs").doc(jobId);
  const snap = await jobRef.get();
  if (!snap.exists) return false;

  const data = snap.data() ?? {};
  if (data.status === "succeeded") return true;

  if (data.type === "notification") {
    const res = await retryNotificationJob(db, messaging, jobId);
    return Boolean(res && !res.error);
  }

  if (data.type === "expiration") {
    const foodItemId =
      typeof data.foodItemId === "string"
        ? data.foodItemId
        : typeof (data.payload as { foodItemId?: string } | undefined)?.foodItemId === "string"
          ? (data.payload as { foodItemId: string }).foodItemId
          : "";
    if (!foodItemId) return false;

    try {
      await expireFoodItemTransactionally(db, foodItemId);
      await jobRef.set(
        {
          status: "succeeded",
          attempts: (Number(data.attempts ?? 0) || 0) + 1,
          lastError: "",
          nextRetryAt: null,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
      return true;
    } catch (err) {
      await recordFailedExpirationJob(db, foodItemId, err);
      return false;
    }
  }

  return false;
}
