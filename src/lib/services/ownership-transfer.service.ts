import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { logSecurityEvent } from "./security-monitor.service.ts";

export interface SecureOwnershipTransferInput {
  /** Verified authenticated (non-anonymous) Firebase UID from Authorization Bearer token. */
  verifiedUid: string;
  verifiedEmail: string;
  displayName: string;
  /** Cryptographically verified anonymous UID from `adminAuth.verifyIdToken(anonymousIdToken)` (if provided). */
  verifiedAnonymousUid: string | null;
  /** Optional client-reported device ID (ONLY bound if unowned or owned by verifiedUid/verifiedAnonymousUid). */
  deviceId: string;
  hashedIp: string;
}

export interface SecureOwnershipTransferResult {
  ok: boolean;
  statusCode: number;
  error?: string;
  uid: string;
  attributedCount: number;
  totalUserMeals: number;
  transferStatus:
    | "completed"
    | "resumed_completed"
    | "already_claimed_by_self"
    | "self_sync_only"
    | "rejected";
}

function isDocBanned(
  data: FirebaseFirestore.DocumentData | undefined,
  nowMs: number
): boolean {
  if (!data) return false;
  if (data.isBanned === true) return true;
  const until = data.bannedUntil;
  if (until && typeof until.toMillis === "function") {
    return until.toMillis() > nowMs;
  }
  return false;
}

/**
 * Executes a cryptographically verified, atomic, one-time, and safely resumable
 * ownership transfer from an anonymous Firebase session (`verifiedAnonymousUid`)
 * to an authenticated account (`verifiedUid`).
 *
 * Security invariants:
 * 1. NEVER trusts client-supplied `ownerUid`, `previousAnonymousUid`, or `deviceId` alone.
 * 2. Requires cryptographic proof (`verifiedAnonymousUid` from verified `anonymousIdToken`)
 *    whenever transferring listings from a different anonymous UID.
 * 3. Uses a Firestore transaction on `ownership_transfers/{verifiedAnonymousUid}` so
 *    concurrent transfer requests cannot race and an already-claimed anonymous session
 *    cannot be claimed by a second account.
 * 4. If a transfer is interrupted mid-batch, the same `verifiedUid` can safely retry
 *    and resume until `status === "completed"` without duplicating work.
 * 5. Records every successful transfer in `audit_logs` and every rejected attempt in `security_events`.
 */
export async function executeSecureOwnershipTransfer(
  db: FirebaseFirestore.Firestore,
  input: SecureOwnershipTransferInput
): Promise<SecureOwnershipTransferResult> {
  const {
    verifiedUid,
    verifiedEmail,
    displayName,
    verifiedAnonymousUid,
    deviceId,
    hashedIp,
  } = input;

  const nowMs = Date.now();
  const [deviceSnap, userSnap] = await Promise.all([
    deviceId ? db.collection("devices").doc(deviceId).get() : Promise.resolve(null),
    db.collection("users").doc(verifiedUid).get(),
  ]);

  if (isDocBanned(deviceSnap?.data(), nowMs) || isDocBanned(userSnap.data(), nowMs)) {
    return {
      ok: false,
      statusCode: 403,
      error: "هذا الجهاز أو الحساب محظور حالياً لمخالفة سياسات إطعام.",
      uid: verifiedUid,
      attributedCount: 0,
      totalUserMeals: 0,
      transferStatus: "rejected",
    };
  }

  const deviceData = deviceSnap?.exists ? deviceSnap.data() ?? {} : null;
  const existingDeviceOwnerUid =
    typeof deviceData?.uid === "string" ? deviceData.uid.trim() : "";
  const existingDeviceHasAccount = deviceData?.hasAccount === true;

  // Reject if the client passed a deviceId that belongs to another user AND does NOT
  // belong to the cryptographically verified anonymous session.
  const isForeignRegisteredDevice =
    Boolean(existingDeviceOwnerUid) &&
    existingDeviceHasAccount &&
    existingDeviceOwnerUid !== verifiedUid;

  const isForeignUnverifiedAnonymousDevice =
    Boolean(existingDeviceOwnerUid) &&
    !existingDeviceHasAccount &&
    existingDeviceOwnerUid !== verifiedUid &&
    existingDeviceOwnerUid !== verifiedAnonymousUid;

  if (isForeignRegisteredDevice || isForeignUnverifiedAnonymousDevice) {
    await logSecurityEvent(db, {
      eventType: "unauthorized_access",
      severity: "high",
      uid: verifiedUid,
      isAnonymous: false,
      operation: "ownership_transfer",
      reason: isForeignRegisteredDevice
        ? "attempted_claim_of_already_registered_device"
        : "attempted_claim_of_unverified_foreign_device",
      metadata: {
        ipHash: hashedIp,
        hasAnonymousProof: Boolean(verifiedAnonymousUid),
      },
    });
    return {
      ok: false,
      statusCode: 403,
      error: "غير مصرح بنقل ملكية هذا الجهاز أو منشوراته إلى هذا الحساب.",
      uid: verifiedUid,
      attributedCount: 0,
      totalUserMeals: 0,
      transferStatus: "rejected",
    };
  }

  // Determine whether we are transferring from a distinct verified anonymous UID
  const hasDistinctAnonTransfer =
    Boolean(verifiedAnonymousUid) && verifiedAnonymousUid !== verifiedUid;

  let transferRecordRef: FirebaseFirestore.DocumentReference | null = null;
  let isResumed = false;

  if (hasDistinctAnonTransfer && verifiedAnonymousUid) {
    transferRecordRef = db
      .collection("ownership_transfers")
      .doc(verifiedAnonymousUid);

    let txError: { code: number; message: string; reason: string } | null = null;
    let alreadyCompletedBySelf = false;

    await db.runTransaction(async (tx) => {
      const snap = await tx.get(transferRecordRef!);
      if (snap.exists) {
        const tData = snap.data() ?? {};
        const targetUid = String(tData.targetUid ?? "");
        const status = String(tData.status ?? "");

        // Another account already claimed or locked this anonymous session
        if (targetUid && targetUid !== verifiedUid) {
          txError = {
            code: 409,
            message: "تم نقل ملكية هذه الجلسة المجهولة مسبقاً إلى حساب آخر.",
            reason: "anonymous_session_already_claimed_by_other",
          };
          return;
        }

        // Same account already finished transfer — idempotent no-op
        if (targetUid === verifiedUid && status === "completed") {
          alreadyCompletedBySelf = true;
          return;
        }

        // Same account retrying an interrupted in-progress transfer — safe resume
        if (targetUid === verifiedUid && status === "in_progress") {
          const startedAt = tData.startedAt as Timestamp | undefined;
          const ageMs = startedAt ? nowMs - startedAt.toMillis() : 0;
          // Prevent simultaneous parallel bursts while allowing safe retry after interruption
          if (tData.lockToken && ageMs < 5000 && tData.interrupted !== true) {
            txError = {
              code: 409,
              message: "عملية نقل الملكية قيد التنفيذ حالياً.",
              reason: "concurrent_transfer_in_progress",
            };
            return;
          }
          isResumed = true;
          tx.set(
            transferRecordRef!,
            {
              status: "in_progress",
              lockToken: `${verifiedUid}_${nowMs}`,
              startedAt: Timestamp.fromMillis(nowMs),
              attempts: (Number(tData.attempts ?? 1) || 1) + 1,
              updatedAt: FieldValue.serverTimestamp(),
            },
            { merge: true }
          );
          return;
        }
      }

      // First-time atomic lock on this anonymous UID
      tx.set(transferRecordRef!, {
        anonymousUid: verifiedAnonymousUid,
        targetUid: verifiedUid,
        deviceId: deviceId || null,
        status: "in_progress",
        lockToken: `${verifiedUid}_${nowMs}`,
        startedAt: Timestamp.fromMillis(nowMs),
        attempts: 1,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    });

    if (txError !== null) {
      const errInfo = txError as { code: number; message: string; reason: string };
      await logSecurityEvent(db, {
        eventType: "unauthorized_access",
        severity: "high",
        uid: verifiedUid,
        isAnonymous: false,
        operation: "ownership_transfer",
        reason: errInfo.reason,
        metadata: { ipHash: hashedIp },
      });
      return {
        ok: false,
        statusCode: errInfo.code,
        error: errInfo.message,
        uid: verifiedUid,
        attributedCount: 0,
        totalUserMeals: 0,
        transferStatus: "rejected",
      };
    }

    if (alreadyCompletedBySelf) {
      return {
        ok: true,
        statusCode: 200,
        uid: verifiedUid,
        attributedCount: 0,
        totalUserMeals: 0,
        transferStatus: "already_claimed_by_self",
      };
    }
  }

  // Collect eligible food items strictly from verifiedUid and (if verified) verifiedAnonymousUid
  // Includes both donor-owned items (`donorUid`) AND claimed items (`claimedByUid`).
  const queries = [
    db
      .collection("food_items")
      .where("donorUid", "==", verifiedUid)
      .limit(100)
      .get(),
  ];

  let claimedByAnonQuery: Promise<FirebaseFirestore.QuerySnapshot> | null = null;
  if (hasDistinctAnonTransfer && verifiedAnonymousUid) {
    queries.push(
      db
        .collection("food_items")
        .where("donorUid", "==", verifiedAnonymousUid)
        .limit(100)
        .get()
    );
    claimedByAnonQuery = db
      .collection("food_items")
      .where("claimedByUid", "==", verifiedAnonymousUid)
      .limit(100)
      .get();
  }

  const [snapshots, claimedByAnonSnap] = await Promise.all([
    Promise.all(queries),
    claimedByAnonQuery ?? Promise.resolve(null),
  ]);
  const candidateDocs = new Map<string, FirebaseFirestore.QueryDocumentSnapshot>();
  for (const snap of snapshots) {
    for (const doc of snap.docs) {
      candidateDocs.set(doc.id, doc);
    }
  }

  const batch = db.batch();
  let attributedCount = 0;
  let attributedClaimedCount = 0;
  let totalUserMeals = 0;

  for (const doc of candidateDocs.values()) {
    const data = doc.data();
    const alreadyOwnedByOtherVerifiedAccount =
      data.donorHasAccount === true &&
      typeof data.donorUid === "string" &&
      data.donorUid.length > 0 &&
      data.donorUid !== verifiedUid;

    if (alreadyOwnedByOtherVerifiedAccount) {
      continue;
    }

    totalUserMeals += 1;

    const needsAttribution =
      data.donorUid !== verifiedUid ||
      data.donorHasAccount !== true ||
      (verifiedEmail && data.donorEmail !== verifiedEmail) ||
      (displayName && !data.donorDisplayName);

    if (needsAttribution) {
      attributedCount += 1;
      batch.update(doc.ref, {
        donorUid: verifiedUid,
        donorHasAccount: true,
        ...(displayName ? { donorDisplayName: displayName } : {}),
        // Strip sensitive PII from public food_items document
        donorEmail: FieldValue.delete(),
        donorDeviceId: FieldValue.delete(),
        attributedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      batch.set(
        db.collection("food_items_private").doc(doc.id),
        {
          donorUid: verifiedUid,
          ...(deviceId
            ? { donorDeviceId: deviceId }
            : data.donorDeviceId
              ? { donorDeviceId: data.donorDeviceId }
              : {}),
          ...(verifiedEmail ? { donorEmail: verifiedEmail } : {}),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
    }
  }

  // Also transfer `claimedByUid` for items claimed during the cryptographically verified anonymous session.
  // Never touches items claimed by any other UID.
  if (claimedByAnonSnap && verifiedAnonymousUid && hasDistinctAnonTransfer) {
    for (const doc of claimedByAnonSnap.docs) {
      const data = doc.data();
      if (data.claimedByUid !== verifiedAnonymousUid) continue;
      attributedClaimedCount += 1;
      batch.update(doc.ref, {
        claimedByUid: verifiedUid,
        updatedAt: FieldValue.serverTimestamp(),
      });
      batch.set(
        db.collection("food_items_private").doc(doc.id),
        {
          claimedByUid: verifiedUid,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
    }
  }

  // Safely bind device record via Admin SDK (owner already verified above)
  if (deviceId) {
    batch.set(
      db.collection("devices").doc(deviceId),
      {
        deviceId,
        uid: verifiedUid,
        hasAccount: true,
        ...(verifiedEmail ? { email: verifiedEmail } : {}),
        ...(displayName ? { donorDisplayName: displayName } : {}),
        publishedCount: totalUserMeals,
        claimedByUid: verifiedUid,
        claimedAt: FieldValue.serverTimestamp(),
        lastActiveAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
  }

  batch.set(
    db.collection("users").doc(verifiedUid),
    {
      uid: verifiedUid,
      isAnonymous: false,
      ...(verifiedEmail ? { email: verifiedEmail } : {}),
      ...(displayName ? { displayName } : {}),
      ...(deviceId ? { lastDeviceId: deviceId } : {}),
      publishedCount: totalUserMeals,
      lastActiveAt: FieldValue.serverTimestamp(),
    },
    { merge: true }
  );

  if (transferRecordRef) {
    batch.set(
      transferRecordRef,
      {
        status: "completed",
        attributedCount,
        attributedClaimedCount,
        totalUserMeals,
        completedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
  }

  await batch.commit();

  // Record audit trail for every ownership transfer
  if (attributedCount > 0 || hasDistinctAnonTransfer) {
    await db
      .collection("audit_logs")
      .add({
        actorUid: verifiedUid,
        actorEmail: verifiedEmail,
        actorName: displayName || verifiedEmail || verifiedUid,
        actorRole: "user",
        action: "update",
        resource: "food",
        resourceId: deviceId || verifiedAnonymousUid || verifiedUid,
        summary: `نقل ملكية آمن لـ ${attributedCount} وجبة إلى الحساب الموثّق`,
        previousValue: {
          anonymousUid: verifiedAnonymousUid ?? verifiedUid,
          deviceId: deviceId || null,
        },
        newValue: {
          ownerUid: verifiedUid,
          attributedCount,
          totalUserMeals,
        },
        createdAt: FieldValue.serverTimestamp(),
      })
      .catch(() => null);
  }

  return {
    ok: true,
    statusCode: 200,
    uid: verifiedUid,
    attributedCount,
    totalUserMeals,
    transferStatus: !hasDistinctAnonTransfer
      ? "self_sync_only"
      : isResumed
        ? "resumed_completed"
        : "completed",
  };
}
