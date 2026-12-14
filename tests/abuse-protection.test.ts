import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { Timestamp } from "firebase-admin/firestore";
import { checkRateLimit } from "../src/lib/services/rate-limit.service.ts";
import { logSecurityEvent } from "../src/lib/services/security-monitor.service.ts";
import {
  MAX_IMAGE_UPLOAD_BYTES,
  MAX_IMAGES_PER_LISTING,
  detectImageMimeFromBytes,
  validateImageUpload,
} from "../src/lib/utils/upload-validator.ts";

/**
 * Serialized in-memory Firestore harness for deterministic concurrency,
 * rate-limiting, and security event verification without touching production.
 */
class SecurityTestFirestore {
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
      async get() {
        const raw = self.getCol(name).get(id);
        return { id, exists: raw !== undefined, data: () => (raw ? { ...raw } : undefined) };
      },
      async set(data: Record<string, unknown>, opts?: { merge?: boolean }) {
        const col = self.getCol(name);
        const norm = self.normalize(data);
        col.set(id, opts?.merge && col.has(id) ? { ...col.get(id)!, ...norm } : norm);
      },
    });
    return {
      doc: (id: string) => makeRef(id),
      async add(data: Record<string, unknown>) {
        const id = `ev_${++self.autoId}`;
        self.getCol(name).set(id, self.normalize(data));
        return { id };
      },
      getAll: () => Array.from(self.getCol(name).values()),
    };
  }

  async runTransaction<T>(fn: (tx: { get: (r: { get: () => Promise<unknown> }) => Promise<unknown>; set: (r: { set: (d: Record<string, unknown>, o?: { merge?: boolean }) => Promise<void> }, d: Record<string, unknown>, o?: { merge?: boolean }) => void }) => Promise<T>): Promise<T> {
    const run = this.txChain.then(async () => {
      const ops: Array<() => Promise<void>> = [];
      const tx = {
        get: (r: { get: () => Promise<unknown> }) => r.get(),
        set: (r: { set: (d: Record<string, unknown>, o?: { merge?: boolean }) => Promise<void> }, d: Record<string, unknown>, o?: { merge?: boolean }) => {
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

describe("Et'aam Abuse Protection & Security Controls (Scenarios 1–13)", () => {
  it("Scenarios 1, 2, 3, 4: App Check providers configured per platform & enforcement rejects missing tokens", () => {
    const flutterBootstrap = fs.readFileSync(
      path.resolve(process.cwd(), "../etaam-mobile/lib/core/services/firebase_bootstrap_service.dart"),
      "utf8"
    );
    const webClient = fs.readFileSync(
      path.resolve(process.cwd(), "src/lib/firebase/client.ts"),
      "utf8"
    );
    const serverAdmin = fs.readFileSync(
      path.resolve(process.cwd(), "src/lib/firebase/admin.ts"),
      "utf8"
    );

    // Scenario 1: Android Play Integrity (release) + Debug (dev)
    assert.ok(flutterBootstrap.includes("AndroidProvider.playIntegrity"));
    assert.ok(flutterBootstrap.includes("AndroidProvider.debug"));
    // Scenario 2: iOS App Attest with DeviceCheck fallback (release) + Debug (dev)
    assert.ok(flutterBootstrap.includes("AppleProvider.appAttestWithDeviceCheckFallback"));
    // Scenario 3: Web Admin reCAPTCHA v3
    assert.ok(webClient.includes("ReCaptchaV3Provider"));
    // Scenario 4: Server App Check verification supports monitor & enforce modes
    assert.ok(serverAdmin.includes("verifyAppCheckHeader"));
    assert.ok(serverAdmin.includes("missing_app_check_token"));
  });

  it("Scenarios 5, 7, 12, 13: Firestore & Storage rules preserve anonymous browsing while blocking hijacks and admin escalation", () => {
    const firestoreRules = fs.readFileSync(
      path.resolve(process.cwd(), "../etaam-firebase/firestore.rules"),
      "utf8"
    );
    const storageRules = fs.readFileSync(
      path.resolve(process.cwd(), "../etaam-firebase/storage.rules"),
      "utf8"
    );

    // Scenario 5 & 13: Anonymous users can browse available listings & bins
    assert.ok(firestoreRules.includes("resource.data.status in ['available', 'claimed', 'expired']"));
    // Scenario 7: Ownership enforced on devices & food_items updates (cannot modify another user's record)
    assert.ok(firestoreRules.includes("resource.data.uid == request.auth.uid"));
    assert.ok(firestoreRules.includes("resource.data.donorUid == request.auth.uid"));
    // Scenario 12: Administrative collections locked to isAdmin() / Admin SDK only
    assert.ok(firestoreRules.includes("match /security_events/{eventId}"));
    assert.ok(firestoreRules.includes("match /rate_limits/{bucketId}"));
    assert.ok(firestoreRules.includes("allow write: if isAdmin();"));
    // Storage rules enforce <= 5 MB, allowed MIME types, safe filename, owner path
    assert.ok(storageRules.includes("5 * 1024 * 1024"));
    assert.ok(storageRules.includes("isSafeImageName(fileName)"));
    assert.ok(storageRules.includes("request.auth.uid == uid"));
  });

  it("Scenario 6: Anonymous user publishing limit (3/hr) blocks 4th request, logs event, and temp-blocks repeated violations", async () => {
    const db = new SecurityTestFirestore();
    const now = new Date("2026-12-14T12:00:00.000Z");

    for (let i = 1; i <= 3; i++) {
      const res = await checkRateLimit(db as unknown as FirebaseFirestore.Firestore, {
        operation: "create_food",
        subjectId: "anon_uid_1",
        secondarySubjectId: "ip_hash_abc",
        isAnonymous: true,
        now,
      });
      assert.equal(res.allowed, true);
      assert.equal(res.remaining, 3 - i);
    }

    // 4th attempt rejected
    const fourth = await checkRateLimit(db as unknown as FirebaseFirestore.Firestore, {
      operation: "create_food",
      subjectId: "anon_uid_1",
      secondarySubjectId: "ip_hash_abc",
      isAnonymous: true,
      now,
    });
    assert.equal(fourth.allowed, false);
    assert.equal(fourth.violations, 1);

    // 5th attempt triggers temporary block
    const fifth = await checkRateLimit(db as unknown as FirebaseFirestore.Firestore, {
      operation: "create_food",
      subjectId: "anon_uid_1",
      secondarySubjectId: "ip_hash_abc",
      isAnonymous: true,
      now,
    });
    assert.equal(fifth.allowed, false);
    assert.equal(fifth.blocked, true);

    const events = db.collection("security_events").getAll();
    assert.ok(events.length >= 2);
    assert.equal(events[0].eventType, "anonymous_abuse_blocked");
  });

  it("Scenarios 8, 9, 10: Upload validator rejects >5MB files, executables/invalid types, >3 images, and repeated upload floods", async () => {
    // Valid JPEG magic bytes
    const validJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    assert.equal(detectImageMimeFromBytes(validJpeg), "image/jpeg");
    assert.equal(
      validateImageUpload({
        bytes: validJpeg,
        declaredContentType: "image/jpeg",
        fileName: "meal_01.jpg",
      }).valid,
      true
    );

    // Scenario 8: Oversized image (> 5 MB) rejected
    const huge = new Uint8Array(MAX_IMAGE_UPLOAD_BYTES + 10);
    huge.set(validJpeg);
    const overRes = validateImageUpload({ bytes: huge, fileName: "big.jpg" });
    assert.equal(overRes.valid, false);

    // Scenario 9: Executable disguised as .jpg (MZ header) rejected
    const fakeExe = new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0, 0, 0, 0, 0, 0, 0, 0]);
    const exeRes = validateImageUpload({
      bytes: fakeExe,
      declaredContentType: "image/jpeg",
      fileName: "innocent.jpg",
    });
    assert.equal(exeRes.valid, false);

    // Max 3 images per listing enforced
    const tooMany = validateImageUpload({
      bytes: validJpeg,
      fileName: "meal_04.jpg",
      existingImageCount: MAX_IMAGES_PER_LISTING,
    });
    assert.equal(tooMany.valid, false);

    // Scenario 10: Repeated anonymous upload attempts blocked after limit (5/hr)
    const db = new SecurityTestFirestore();
    const now = new Date("2026-12-14T12:00:00.000Z");
    let allowedCount = 0;
    for (let i = 0; i < 8; i++) {
      const r = await checkRateLimit(db as unknown as FirebaseFirestore.Firestore, {
        operation: "upload_image",
        subjectId: "anon_uploader",
        isAnonymous: true,
        now,
      });
      if (r.allowed) allowedCount += 1;
    }
    assert.equal(allowedCount, 5);
  });

  it("Scenario 11: Concurrent burst of 15 requests cannot bypass 5/hr transactional rate limit", async () => {
    const db = new SecurityTestFirestore();
    const now = new Date("2026-12-14T12:00:00.000Z");

    const burst = await Promise.all(
      Array.from({ length: 15 }, () =>
        checkRateLimit(db as unknown as FirebaseFirestore.Firestore, {
          operation: "create_food",
          subjectId: "auth_user_burst",
          isAnonymous: false,
          now,
        })
      )
    );

    const allowed = burst.filter((r) => r.allowed).length;
    const rejected = burst.filter((r) => !r.allowed).length;
    assert.equal(allowed, 5);
    assert.equal(rejected, 10);
  });

  it("Abuse monitoring strips sensitive keys (tokens, passwords, emails) from metadata", async () => {
    const db = new SecurityTestFirestore();
    await logSecurityEvent(db as unknown as FirebaseFirestore.Firestore, {
      eventType: "unauthorized_access",
      severity: "high",
      uid: "u_123",
      operation: "admin_login",
      reason: "forbidden",
      metadata: {
        password: "secret",
        token: "eyJ...",
        email: "a@b.com",
        ipHash: "safe_hash_123",
      },
    });
    const saved = db.collection("security_events").getAll()[0];
    const meta = saved.metadata as Record<string, unknown>;
    assert.equal(meta.password, undefined);
    assert.equal(meta.token, undefined);
    assert.equal(meta.email, undefined);
    assert.equal(meta.ipHash, "safe_hash_123");
  });
});
