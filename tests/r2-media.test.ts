import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Timestamp } from "firebase-admin/firestore";
import {
  buildR2ObjectKey,
  isSafeObjectKey,
  parseR2StorageRef,
} from "../src/lib/storage/r2.client.ts";
import {
  verifyMediaScopePolicy,
  verifyUserAndDeviceStanding,
} from "../src/lib/services/media-auth.service.ts";
import { validateImageUpload } from "../src/lib/utils/upload-validator.ts";

class InMemoryFirestore {
  private cols = new Map<string, Map<string, Record<string, unknown>>>();

  setDoc(col: string, id: string, data: Record<string, unknown>) {
    let map = this.cols.get(col);
    if (!map) {
      map = new Map();
      this.cols.set(col, map);
    }
    map.set(id, data);
  }

  collection(name: string) {
    const self = this;
    return {
      doc: (id: string) => ({
        async get() {
          const data = self.cols.get(name)?.get(id);
          return {
            id,
            exists: data !== undefined,
            data: () => (data ? { ...data } : undefined),
          };
        },
      }),
    };
  }
}

describe("Cloudflare R2 Media Architecture & Security Controls", () => {
  it("separates public (food/banners) and private (support) keys and rejects traversal", () => {
    const foodKey = buildR2ObjectKey({
      scope: "food_image",
      ownerId: "uid_abc",
      mimeType: "image/webp",
      uploadId: "up12345678",
      now: new Date("2026-12-15T00:00:00Z"),
    });
    assert.equal(foodKey.visibility, "public");
    assert.equal(foodKey.objectKey, "food/2026/12/uid_abc/up12345678.webp");
    assert.equal(foodKey.storageRef, "r2:public:food/2026/12/uid_abc/up12345678.webp");

    const supportKey = buildR2ObjectKey({
      scope: "support_attachment",
      ownerId: "hw_dev01",
      mimeType: "image/jpeg",
      uploadId: "sup12345678",
    });
    assert.equal(supportKey.visibility, "private");
    assert.equal(supportKey.objectKey, "support/hw_dev01/sup12345678.jpg");
    assert.equal(supportKey.storageRef, "r2:private:support/hw_dev01/sup12345678.jpg");

    assert.deepEqual(parseR2StorageRef(supportKey.storageRef), {
      visibility: "private",
      objectKey: "support/hw_dev01/sup12345678.jpg",
    });
    assert.equal(parseR2StorageRef("r2:private:../secret.jpg"), null);
    assert.equal(isSafeObjectKey("/etc/passwd"), false);
    assert.equal(isSafeObjectKey("food/../evil.jpg"), false);
  });

  it("rejects declared MIME mismatch against binary magic bytes", () => {
    const validJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const mismatch = validateImageUpload({
      bytes: validJpeg,
      declaredContentType: "image/png",
    });
    assert.equal(mismatch.valid, false);

    const match = validateImageUpload({
      bytes: validJpeg,
      declaredContentType: "image/jpeg",
    });
    assert.equal(match.valid, true);
    assert.equal(match.detectedMime, "image/jpeg");
  });

  it("enforces user ban, temporary device ban, and strict device ownership", async () => {
    const db = new InMemoryFirestore();
    const nowMs = Date.parse("2026-12-15T12:00:00Z");

    db.setDoc("users", "u_banned", { isBanned: true });
    db.setDoc("devices", "hw_tempban", {
      uid: "u_ok",
      bannedUntil: Timestamp.fromMillis(nowMs + 60_000),
    });
    db.setDoc("devices", "hw_other", { uid: "u_someone_else" });
    db.setDoc("devices", "hw_mine", { uid: "u_ok" });

    const r1 = await verifyUserAndDeviceStanding(
      db as unknown as FirebaseFirestore.Firestore,
      { uid: "u_banned", nowMs }
    );
    assert.equal(r1.allowed, false);
    assert.equal(r1.reason, "user_banned");

    const r2 = await verifyUserAndDeviceStanding(
      db as unknown as FirebaseFirestore.Firestore,
      { uid: "u_ok", deviceId: "hw_tempban", nowMs }
    );
    assert.equal(r2.allowed, false);
    assert.equal(r2.reason, "device_banned");

    const r3 = await verifyUserAndDeviceStanding(
      db as unknown as FirebaseFirestore.Firestore,
      {
        uid: "u_ok",
        deviceId: "hw_other",
        requireDeviceOwnership: true,
        nowMs,
      }
    );
    assert.equal(r3.allowed, false);
    assert.equal(r3.reason, "device_not_owned");

    const r4 = await verifyUserAndDeviceStanding(
      db as unknown as FirebaseFirestore.Firestore,
      {
        uid: "u_ok",
        deviceId: "hw_mine",
        requireDeviceOwnership: true,
        nowMs,
      }
    );
    assert.equal(r4.allowed, true);
  });

  it("enforces app_settings/global featureAccess and guest support limits", async () => {
    const db = new InMemoryFirestore();
    db.setDoc("app_settings", "global", {
      featureAccess: { publishFood: true },
      supportSettings: {
        enabled: true,
        allowGuestMessages: true,
        guestMessageLimit: 2,
      },
    });
    db.setDoc("support_chats", "hw_guest", { guestMessageCount: 2 });

    const foodAnon = await verifyMediaScopePolicy(
      db as unknown as FirebaseFirestore.Firestore,
      { scope: "food_image", isAnonymous: true }
    );
    assert.equal(foodAnon.allowed, false);

    const foodAuth = await verifyMediaScopePolicy(
      db as unknown as FirebaseFirestore.Firestore,
      { scope: "food_image", isAnonymous: false }
    );
    assert.equal(foodAuth.allowed, true);

    const supportGuest = await verifyMediaScopePolicy(
      db as unknown as FirebaseFirestore.Firestore,
      { scope: "support_attachment", isAnonymous: true, deviceId: "hw_guest" }
    );
    assert.equal(supportGuest.allowed, false);
    assert.equal(supportGuest.reason, "guest_support_limit_reached");
  });
});
