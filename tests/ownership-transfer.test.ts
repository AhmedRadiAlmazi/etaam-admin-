import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { Timestamp } from "firebase-admin/firestore";
import { executeSecureOwnershipTransfer } from "../src/lib/services/ownership-transfer.service.ts";

/**
 * Serialized, transactional in-memory Firestore harness supporting
 * `get`, `set`, `update`, `add`, `where`, `limit`, `batch`, and `runTransaction`
 * to deterministically verify all 10 ownership-transfer security scenarios.
 */
class OwnershipTestFirestore {
  store = new Map<string, Map<string, Record<string, unknown>>>();
  private txChain: Promise<unknown> = Promise.resolve();
  private autoId = 0;

  private getCol(name: string) {
    let col = this.store.get(name);
    if (!col) {
      col = new Map();
      this.store.set(name, col);
    }
    return col;
  }

  private normalize(data: Record<string, unknown>) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(data)) {
      if (v && typeof v === "object" && v.constructor?.name === "ServerTimestampTransform") {
        out[k] = Timestamp.now();
      } else {
        out[k] = v;
      }
    }
    return out;
  }

  collection(name: string) {
    const self = this;
    const makeRef = (id: string) => ({
      id,
      path: `${name}/${id}`,
      async get() {
        const raw = self.getCol(name).get(id);
        return {
          id,
          exists: raw !== undefined,
          data: () => (raw ? { ...raw } : undefined),
          ref: makeRef(id),
        };
      },
      async set(data: Record<string, unknown>, opts?: { merge?: boolean }) {
        const col = self.getCol(name);
        const norm = self.normalize(data);
        col.set(id, opts?.merge && col.has(id) ? { ...col.get(id)!, ...norm } : norm);
      },
      async update(data: Record<string, unknown>) {
        const col = self.getCol(name);
        const prev = col.get(id);
        if (!prev) throw new Error(`NOT_FOUND: ${name}/${id}`);
        col.set(id, { ...prev, ...self.normalize(data) });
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
        let entries = Array.from(self.getCol(name).entries()).filter(([, doc]) =>
          filters.every((f) => f.op === "==" && doc[f.field] === f.value)
        );
        if (typeof maxLimit === "number") entries = entries.slice(0, maxLimit);
        return {
          empty: entries.length === 0,
          size: entries.length,
          docs: entries.map(([id, doc]) => ({
            id,
            exists: true,
            data: () => ({ ...doc }),
            ref: makeRef(id),
          })),
        };
      },
    });

    return {
      doc: (id: string) => makeRef(id),
      where: (field: string, op: string, value: unknown) =>
        makeQuery([{ field, op, value }]),
      async add(data: Record<string, unknown>) {
        const id = `doc_${++self.autoId}`;
        self.getCol(name).set(id, self.normalize(data));
        return { id };
      },
      getAll: () => Array.from(self.getCol(name).values()),
    };
  }

  batch() {
    const ops: Array<() => Promise<void>> = [];
    return {
      set(
        ref: { set: (d: Record<string, unknown>, o?: { merge?: boolean }) => Promise<void> },
        d: Record<string, unknown>,
        o?: { merge?: boolean }
      ) {
        ops.push(() => ref.set(d, o));
      },
      update(
        ref: { update: (d: Record<string, unknown>) => Promise<void> },
        d: Record<string, unknown>
      ) {
        ops.push(() => ref.update(d));
      },
      async commit() {
        for (const op of ops) await op();
      },
    };
  }

  async runTransaction<T>(
    fn: (tx: {
      get: (r: { get: () => Promise<unknown> }) => Promise<unknown>;
      set: (r: { set: (d: Record<string, unknown>, o?: { merge?: boolean }) => Promise<void> }, d: Record<string, unknown>, o?: { merge?: boolean }) => void;
    }) => Promise<T>
  ): Promise<T> {
    const run = this.txChain.then(async () => {
      const ops: Array<() => Promise<void>> = [];
      const tx = {
        get: (r: { get: () => Promise<unknown> }) => r.get(),
        set: (
          r: { set: (d: Record<string, unknown>, o?: { merge?: boolean }) => Promise<void> },
          d: Record<string, unknown>,
          o?: { merge?: boolean }
        ) => {
          ops.push(() => r.set(d, o));
        },
      };
      const res = await fn(tx);
      for (const op of ops) await op();
      return res;
    });
    this.txChain = run.catch(() => undefined);
    return run;
  }
}

async function seedAnonymousInstallation(db: OwnershipTestFirestore) {
  await db.collection("devices").doc("hw_2991b63f2405bb57").set({
    deviceId: "hw_2991b63f2405bb57",
    uid: "anon_uid_A",
    hasAccount: false,
    platform: "android",
  });
  await db.collection("food_items").doc("meal_1").set({
    title: "أرز بالدجاج",
    donorUid: "anon_uid_A",
    donorDeviceId: "hw_2991b63f2405bb57",
    donorHasAccount: false,
    status: "available",
  });
  await db.collection("food_items").doc("meal_2").set({
    title: "خبز طازج",
    donorUid: "anon_uid_A",
    donorDeviceId: "hw_2991b63f2405bb57",
    donorHasAccount: false,
    status: "claimed",
  });
}

describe("Anonymous Device Identity & Ownership Transfer Security (Scenarios 1–10)", () => {
  it("Scenarios 1, 2, 10: Anonymous user publishes, signs in with verified anonymousIdToken, claims listings, logs audit, and preserves data", async () => {
    const db = new OwnershipTestFirestore();
    await seedAnonymousInstallation(db);

    const res = await executeSecureOwnershipTransfer(
      db as unknown as FirebaseFirestore.Firestore,
      {
        verifiedUid: "real_uid_alice",
        verifiedEmail: "alice@etaam.org",
        displayName: "أليس",
        verifiedAnonymousUid: "anon_uid_A", // Cryptographically verified from anonymousIdToken
        deviceId: "hw_2991b63f2405bb57",
        hashedIp: "ip_1",
      }
    );

    assert.equal(res.ok, true);
    assert.equal(res.statusCode, 200);
    assert.equal(res.attributedCount, 2);
    assert.equal(res.totalUserMeals, 2);
    assert.equal(res.transferStatus, "completed");

    // Verify listings transferred & still accessible
    const m1 = await db.collection("food_items").doc("meal_1").get();
    const m2 = await db.collection("food_items").doc("meal_2").get();
    assert.equal(m1.data()?.donorUid, "real_uid_alice");
    assert.equal(m1.data()?.donorHasAccount, true);
    assert.equal(m1.data()?.status, "available");
    assert.equal(m2.data()?.donorUid, "real_uid_alice");

    // Verify device bound to real_uid_alice
    const dev = await db.collection("devices").doc("hw_2991b63f2405bb57").get();
    assert.equal(dev.data()?.uid, "real_uid_alice");
    assert.equal(dev.data()?.hasAccount, true);

    // Verify audit log created
    const audits = db.collection("audit_logs").getAll();
    assert.equal(audits.length, 1);
    assert.equal(audits[0].actorUid, "real_uid_alice");
  });

  it("Scenarios 3 & 6: Another installation submitting a stolen deviceId without anonymousIdToken is REJECTED (403)", async () => {
    const db = new OwnershipTestFirestore();
    await seedAnonymousInstallation(db);

    const attack = await executeSecureOwnershipTransfer(
      db as unknown as FirebaseFirestore.Firestore,
      {
        verifiedUid: "attacker_uid_bob",
        verifiedEmail: "bob@evil.test",
        displayName: "Bob",
        verifiedAnonymousUid: null, // Attacker does NOT hold Google-signed token for anon_uid_A
        deviceId: "hw_2991b63f2405bb57", // Stolen deviceId from public food_items
        hashedIp: "ip_attacker",
      }
    );

    assert.equal(attack.ok, false);
    assert.equal(attack.statusCode, 403);
    assert.equal(attack.attributedCount, 0);

    // Original listings & device remain completely untouched
    const m1 = await db.collection("food_items").doc("meal_1").get();
    const dev = await db.collection("devices").doc("hw_2991b63f2405bb57").get();
    assert.equal(m1.data()?.donorUid, "anon_uid_A");
    assert.equal(dev.data()?.uid, "anon_uid_A");

    // Security event logged
    const events = db.collection("security_events").getAll();
    assert.equal(events.length, 1);
    assert.equal(events[0].eventType, "unauthorized_access");
  });

  it("Scenarios 4 & 9: A second account attempting to claim an already-claimed device/session is REJECTED", async () => {
    const db = new OwnershipTestFirestore();
    await seedAnonymousInstallation(db);

    // Alice legitimately claims first
    const first = await executeSecureOwnershipTransfer(
      db as unknown as FirebaseFirestore.Firestore,
      {
        verifiedUid: "real_uid_alice",
        verifiedEmail: "alice@etaam.org",
        displayName: "أليس",
        verifiedAnonymousUid: "anon_uid_A",
        deviceId: "hw_2991b63f2405bb57",
        hashedIp: "ip_1",
      }
    );
    assert.equal(first.ok, true);

    // Account 2 tries to claim the same device / anonymous session
    const secondAccount = await executeSecureOwnershipTransfer(
      db as unknown as FirebaseFirestore.Firestore,
      {
        verifiedUid: "real_uid_charlie",
        verifiedEmail: "charlie@etaam.org",
        displayName: "تشارلي",
        verifiedAnonymousUid: "anon_uid_A",
        deviceId: "hw_2991b63f2405bb57",
        hashedIp: "ip_2",
      }
    );
    assert.equal(secondAccount.ok, false);
    assert.equal(secondAccount.statusCode, 403);

    // Alice re-calling with the same already-completed session is an idempotent 0-change no-op
    const aliceRepeat = await executeSecureOwnershipTransfer(
      db as unknown as FirebaseFirestore.Firestore,
      {
        verifiedUid: "real_uid_alice",
        verifiedEmail: "alice@etaam.org",
        displayName: "أليس",
        verifiedAnonymousUid: "anon_uid_A",
        deviceId: "hw_2991b63f2405bb57",
        hashedIp: "ip_1",
      }
    );
    assert.equal(aliceRepeat.ok, true);
    assert.equal(aliceRepeat.transferStatus, "already_claimed_by_self");
    assert.equal(aliceRepeat.attributedCount, 0);
  });

  it("Scenario 5: Firestore rules forbid clients from directly mutating donorUid or device uid", () => {
    const rules = fs.readFileSync(
      path.resolve(process.cwd(), "../etaam-firebase/firestore.rules"),
      "utf8"
    );
    // Devices cannot have uid, claimedByUid, or claimedAt modified by clients
    assert.ok(rules.includes("'uid', 'claimedByUid', 'claimedAt'"));
    assert.ok(rules.includes("resource.data.uid == request.auth.uid"));
    // ownership_transfers is Admin SDK write-only
    assert.ok(rules.includes("match /ownership_transfers/{transferId}"));
    // food_items updates use strict affectedKeys().hasOnly(...) that never include donorUid
    assert.ok(rules.includes(".hasOnly(['status', 'depositedAt', 'updatedAt'])"));
    assert.ok(rules.includes(".hasOnly(['status', 'claimedAt', 'claimedByUid', 'updatedAt'])"));
  });

  it("Scenario 7: Two simultaneous ownership transfer requests allow only ONE winner without conflict", async () => {
    const db = new OwnershipTestFirestore();
    await seedAnonymousInstallation(db);

    const [r1, r2] = await Promise.all([
      executeSecureOwnershipTransfer(db as unknown as FirebaseFirestore.Firestore, {
        verifiedUid: "real_uid_alice",
        verifiedEmail: "alice@etaam.org",
        displayName: "أليس",
        verifiedAnonymousUid: "anon_uid_A",
        deviceId: "hw_2991b63f2405bb57",
        hashedIp: "ip_1",
      }),
      executeSecureOwnershipTransfer(db as unknown as FirebaseFirestore.Firestore, {
        verifiedUid: "real_uid_bob",
        verifiedEmail: "bob@etaam.org",
        displayName: "بوب",
        verifiedAnonymousUid: "anon_uid_A",
        deviceId: "hw_2991b63f2405bb57",
        hashedIp: "ip_2",
      }),
    ]);

    const winners = [r1, r2].filter((r) => r.ok && r.attributedCount > 0);
    const losers = [r1, r2].filter((r) => !r.ok);
    assert.equal(winners.length, 1);
    assert.equal(losers.length, 1);
  });

  it("Scenario 8: An interrupted transfer can be safely resumed and completed by the same verified owner", async () => {
    const db = new OwnershipTestFirestore();
    await seedAnonymousInstallation(db);

    // Simulate an interrupted transfer left in `in_progress` state
    await db.collection("ownership_transfers").doc("anon_uid_A").set({
      anonymousUid: "anon_uid_A",
      targetUid: "real_uid_alice",
      deviceId: "hw_2991b63f2405bb57",
      status: "in_progress",
      interrupted: true,
      startedAt: Timestamp.fromMillis(Date.now() - 30_000),
      attempts: 1,
    });

    const resumed = await executeSecureOwnershipTransfer(
      db as unknown as FirebaseFirestore.Firestore,
      {
        verifiedUid: "real_uid_alice",
        verifiedEmail: "alice@etaam.org",
        displayName: "أليس",
        verifiedAnonymousUid: "anon_uid_A",
        deviceId: "hw_2991b63f2405bb57",
        hashedIp: "ip_1",
      }
    );

    assert.equal(resumed.ok, true);
    assert.equal(resumed.transferStatus, "resumed_completed");
    assert.equal(resumed.attributedCount, 2);

    const transferDoc = await db.collection("ownership_transfers").doc("anon_uid_A").get();
    assert.equal(transferDoc.data()?.status, "completed");
  });
});
