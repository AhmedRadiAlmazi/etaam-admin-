import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Timestamp } from "firebase-admin/firestore";
import {
  resolveExpirationPolicy,
  splitHoursMinutes,
  combineHoursMinutes,
  formatRemainingTimeAr,
} from "../src/lib/utils/expiration-policy.ts";
import {
  expireFoodItemTransactionally,
  runExpirationSweep,
} from "../src/lib/services/expiration.service.ts";
import {
  deliverNotificationReliably,
  retryNotificationJob,
} from "../src/lib/services/notification-delivery.service.ts";

/**
 * Lightweight, concurrency-safe in-memory Firestore double that supports
 * `collection`, `doc`, `get`, `set`, `create`, `update`, `where`, `limit`,
 * and serialized `runTransaction` so all expiration, counter, concurrency,
 * and retry scenarios can be verified deterministically without touching
 * production data.
 */
class InMemoryFirestore {
  store = new Map<string, Map<string, Record<string, unknown>>>();
  private txChain: Promise<unknown> = Promise.resolve();

  private getCol(name: string): Map<string, Record<string, unknown>> {
    let col = this.store.get(name);
    if (!col) {
      col = new Map();
      this.store.set(name, col);
    }
    return col;
  }

  private resolveValue(val: unknown): unknown {
    if (val && typeof val === "object" && val.constructor?.name === "ServerTimestampTransform") {
      return Timestamp.now();
    }
    return val;
  }

  private normalizeData(data: Record<string, unknown>): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(data)) {
      out[k] = this.resolveValue(v);
    }
    return out;
  }

  private compareValues(a: unknown, b: unknown): number {
    const toMs = (x: unknown): number | null => {
      if (x instanceof Timestamp) return x.toMillis();
      if (x instanceof Date) return x.getTime();
      if (typeof x === "number") return x;
      return null;
    };
    const am = toMs(a);
    const bm = toMs(b);
    if (am !== null && bm !== null) return am - bm;
    if (a === b) return 0;
    return String(a) < String(b) ? -1 : 1;
  }

  collection(name: string) {
    const self = this;
    const makeDocRef = (id: string) => ({
      id,
      path: `${name}/${id}`,
      async get() {
        const col = self.getCol(name);
        const raw = col.get(id);
        return {
          id,
          exists: raw !== undefined,
          data: () => (raw ? { ...raw } : undefined),
          ref: makeDocRef(id),
        };
      },
      async create(data: Record<string, unknown>) {
        const col = self.getCol(name);
        if (col.has(id)) {
          const err = new Error("ALREADY_EXISTS") as Error & { code: number };
          err.code = 6;
          throw err;
        }
        col.set(id, self.normalizeData(data));
      },
      async set(data: Record<string, unknown>, opts?: { merge?: boolean }) {
        const col = self.getCol(name);
        const norm = self.normalizeData(data);
        if (opts?.merge && col.has(id)) {
          col.set(id, { ...col.get(id)!, ...norm });
        } else {
          col.set(id, norm);
        }
      },
      async update(data: Record<string, unknown>) {
        const col = self.getCol(name);
        const prev = col.get(id);
        if (!prev) {
          const err = new Error("NOT_FOUND") as Error & { code: number };
          err.code = 5;
          throw err;
        }
        col.set(id, { ...prev, ...self.normalizeData(data) });
      },
    });

    type Filter = { field: string; op: string; value: unknown };
    const makeQuery = (filters: Filter[] = [], maxLimit?: number) => ({
      where(field: string, op: string, value: unknown) {
        return makeQuery([...filters, { field, op, value }], maxLimit);
      },
      limit(n: number) {
        return makeQuery(filters, n);
      },
      async get() {
        const col = self.getCol(name);
        let entries = Array.from(col.entries()).filter(([, doc]) =>
          filters.every((f) => {
            const val = doc[f.field];
            if (f.op === "==") return val === f.value;
            if (f.op === "<=") return self.compareValues(val, f.value) <= 0;
            if (f.op === ">=") return self.compareValues(val, f.value) >= 0;
            return false;
          })
        );
        if (typeof maxLimit === "number") {
          entries = entries.slice(0, maxLimit);
        }
        return {
          empty: entries.length === 0,
          size: entries.length,
          docs: entries.map(([id, doc]) => ({
            id,
            exists: true,
            data: () => ({ ...doc }),
            ref: makeDocRef(id),
          })),
        };
      },
    });

    return {
      doc: (id: string) => makeDocRef(id),
      where: (field: string, op: string, value: unknown) =>
        makeQuery([{ field, op, value }]),
      limit: (n: number) => makeQuery([], n),
      get: () => makeQuery().get(),
    };
  }

  async runTransaction<T>(
    fn: (tx: {
      get: (ref: { get: () => Promise<unknown> }) => Promise<unknown>;
      set: (ref: { set: (d: Record<string, unknown>, o?: { merge?: boolean }) => Promise<void> }, d: Record<string, unknown>, o?: { merge?: boolean }) => void;
      update: (ref: { update: (d: Record<string, unknown>) => Promise<void> }, d: Record<string, unknown>) => void;
    }) => Promise<T>
  ): Promise<T> {
    // Serialize transactions like Firestore optimistic concurrency control
    const run = this.txChain.then(async () => {
      const pendingOps: Array<() => Promise<void>> = [];
      const tx = {
        get: (ref: { get: () => Promise<unknown> }) => ref.get(),
        set: (
          ref: { set: (d: Record<string, unknown>, o?: { merge?: boolean }) => Promise<void> },
          d: Record<string, unknown>,
          o?: { merge?: boolean }
        ) => {
          pendingOps.push(() => ref.set(d, o));
        },
        update: (
          ref: { update: (d: Record<string, unknown>) => Promise<void> },
          d: Record<string, unknown>
        ) => {
          pendingOps.push(() => ref.update(d));
        },
      };
      const result = await fn(tx);
      for (const op of pendingOps) {
        await op();
      }
      return result;
    });
    this.txChain = run.catch(() => undefined);
    return run;
  }
}

describe("Food Expiration Policies & Transactional Engine (Scenarios 1–10)", () => {
  it("Scenarios 1, 2, 3: Food expires accurately after 2h, 4h, and 12h from actual publication time", () => {
    const base = new Date("2026-12-14T10:00:00.000Z");

    const itemA = resolveExpirationPolicy({
      baseTime: base,
      categoryDefaultMinutes: 120, // 2 hours
      categoryPolicyEnabled: true,
    });
    const itemB = resolveExpirationPolicy({
      baseTime: base,
      categoryDefaultMinutes: 240, // 4 hours
      categoryPolicyEnabled: true,
    });
    const itemC = resolveExpirationPolicy({
      baseTime: base,
      categoryDefaultMinutes: 720, // 12 hours
      categoryPolicyEnabled: true,
    });

    assert.equal(itemA.expiresAt.toISOString(), "2026-12-14T12:00:00.000Z");
    assert.equal(itemA.source, "category");
    assert.equal(itemB.expiresAt.toISOString(), "2026-12-14T14:00:00.000Z");
    assert.equal(itemC.expiresAt.toISOString(), "2026-12-14T22:00:00.000Z");
    assert.deepEqual(splitHoursMinutes(150), { hours: 2, minutes: 30 });
    assert.equal(combineHoursMinutes(2, 30), 150);
  });

  it("Scenario 4: Admin changing or disabling a category policy updates resolution & falls back to system default", () => {
    const base = new Date("2026-12-14T10:00:00.000Z");

    // Updated category duration (3 hours)
    const updatedCat = resolveExpirationPolicy({
      baseTime: base,
      categoryDefaultMinutes: 180,
      categoryPolicyEnabled: true,
      systemDefaultMinutes: 300,
    });
    assert.equal(updatedCat.durationMinutes, 180);
    assert.equal(updatedCat.source, "category");

    // Disabled category falls back to admin system default (5 hours = 300 min)
    const disabledCat = resolveExpirationPolicy({
      baseTime: base,
      categoryDefaultMinutes: 180,
      categoryPolicyEnabled: false,
      systemDefaultMinutes: 300,
    });
    assert.equal(disabledCat.durationMinutes, 300);
    assert.equal(disabledCat.source, "system_default");
    assert.equal(disabledCat.expiresAt.toISOString(), "2026-12-14T15:00:00.000Z");
  });

  it("Scenario 5: Individual listing custom expiration duration overrides category & system default", () => {
    const base = new Date("2026-12-14T10:00:00.000Z");
    const custom = resolveExpirationPolicy({
      baseTime: base,
      customExpiryMinutes: 90, // 1h 30m custom override
      categoryDefaultMinutes: 240,
      categoryPolicyEnabled: true,
      systemDefaultMinutes: 360,
    });

    assert.equal(custom.source, "custom");
    assert.equal(custom.durationMinutes, 90);
    assert.equal(custom.expiresAt.toISOString(), "2026-12-14T11:30:00.000Z");
  });

  it("Scenario 6: Remaining-time helper flips immediately when listing expires while viewed", () => {
    const expiresAt = new Date("2026-12-14T12:00:00.000Z");
    const before = formatRemainingTimeAr(expiresAt, new Date("2026-12-14T11:30:00.000Z"));
    assert.equal(before.isExpired, false);
    assert.equal(before.isExpiringSoon, true);

    const after = formatRemainingTimeAr(expiresAt, new Date("2026-12-14T12:00:05.000Z"));
    assert.equal(after.isExpired, true);
    assert.equal(after.label, "انتهت الصلاحية");
  });

  it("Scenario 7: Failed notification is recorded in background_jobs and retried without duplicates", async () => {
    const db = new InMemoryFirestore();
    let shouldFail = true;
    let sendCount = 0;

    const fakeMessaging = {
      async send() {
        sendCount += 1;
        if (shouldFail) {
          throw new Error("FCM transient 503");
        }
        return "msg_ok_1";
      },
    };

    const first = await deliverNotificationReliably(
      db as unknown as FirebaseFirestore.Firestore,
      fakeMessaging,
      {
        dedupeKey: "food_available_item_1",
        notificationType: "new_food_nearby",
        title: "طعام جديد متاح",
        body: "وجبة متاحة الآن",
        foodItemId: "item_1",
        binId: "bin_1",
        fcmTopic: "geo_sfxr0",
      }
    );

    assert.equal(first.createdNotification, true);
    assert.equal(first.pushSent, false);
    assert.ok(first.error?.includes("503"));

    const failedJobSnap = await db.collection("background_jobs").doc(first.jobId).get();
    assert.equal(failedJobSnap.data()?.status, "failed");
    assert.equal(failedJobSnap.data()?.attempts, 1);

    // Retry once FCM recovers
    shouldFail = false;
    const retryRes = await retryNotificationJob(
      db as unknown as FirebaseFirestore.Firestore,
      fakeMessaging,
      first.jobId
    );
    assert.equal(retryRes?.pushSent, true);
    assert.equal(retryRes?.createdNotification, false); // Not duplicated in Firestore

    const succeededJobSnap = await db.collection("background_jobs").doc(first.jobId).get();
    assert.equal(succeededJobSnap.data()?.status, "succeeded");

    // Second retry must be a no-op (strict deduplication)
    const duplicateAttempt = await retryNotificationJob(
      db as unknown as FirebaseFirestore.Firestore,
      fakeMessaging,
      first.jobId
    );
    assert.equal(duplicateAttempt?.pushSent, false);
    assert.equal(sendCount, 2); // 1 failed + 1 succeeded, never 3
  });

  it("Scenarios 8, 9, 10: Concurrent expiration workers expire an item once, hide it from available queries, and keep bin counters exact", async () => {
    const db = new InMemoryFirestore();
    const published = new Date("2026-12-14T08:00:00.000Z");
    const expires = new Date("2026-12-14T10:00:00.000Z");
    const checkNow = new Date("2026-12-14T10:05:00.000Z");

    await db.collection("app_settings").doc("global").set({
      maxPendingDepositMinutes: 60,
      defaultFoodExpiryMinutes: 240,
    });
    await db.collection("bins").doc("bin_1").set({
      name: "حاوية الحي",
      availableFoodCount: 2,
      status: "active",
    });
    await db.collection("food_items").doc("item_expired").set({
      title: "وجبة منتهية",
      binId: "bin_1",
      status: "available",
      publishedAt: Timestamp.fromDate(published),
      expiresAt: Timestamp.fromDate(expires),
      binCountSynced: "available",
    });
    await db.collection("food_items").doc("item_active").set({
      title: "وجبة طازجة",
      binId: "bin_1",
      status: "available",
      publishedAt: Timestamp.fromDate(published),
      expiresAt: Timestamp.fromDate(new Date("2026-12-14T20:00:00.000Z")),
      binCountSynced: "available",
    });

    // Scenario 8: 5 concurrent processes try to expire the exact same listing simultaneously
    const results = await Promise.all([
      expireFoodItemTransactionally(db as unknown as FirebaseFirestore.Firestore, "item_expired", { now: checkNow }),
      expireFoodItemTransactionally(db as unknown as FirebaseFirestore.Firestore, "item_expired", { now: checkNow }),
      expireFoodItemTransactionally(db as unknown as FirebaseFirestore.Firestore, "item_expired", { now: checkNow }),
      expireFoodItemTransactionally(db as unknown as FirebaseFirestore.Firestore, "item_expired", { now: checkNow }),
      expireFoodItemTransactionally(db as unknown as FirebaseFirestore.Firestore, "item_expired", { now: checkNow }),
    ]);

    const expiredWinners = results.filter((r) => r.expired);
    const binDecrements = results.filter((r) => r.binDecremented);
    assert.equal(expiredWinners.length, 1);
    assert.equal(binDecrements.length, 1);

    // Scenario 10: Bin counter decremented from 2 -> 1 (not 0 or negative)
    const binSnap = await db.collection("bins").doc("bin_1").get();
    assert.equal(binSnap.data()?.availableFoodCount, 1);

    // Scenario 9: Expired food no longer appears in available search queries
    const availableQuery = await db
      .collection("food_items")
      .where("status", "==", "available")
      .get();
    assert.equal(availableQuery.docs.length, 1);
    assert.equal(availableQuery.docs[0].id, "item_active");

    // Running full sweep after expiration is idempotent and does not decrement again
    const sweepRes = await runExpirationSweep(
      db as unknown as FirebaseFirestore.Firestore,
      { now: checkNow, respectLease: false }
    );
    assert.equal(sweepRes.totalExpired, 0);
    const binAfterSweep = await db.collection("bins").doc("bin_1").get();
    assert.equal(binAfterSweep.data()?.availableFoodCount, 1);
  });
});
