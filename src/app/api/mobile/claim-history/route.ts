import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminAuth, getAdminFirestore } from "@/lib/firebase/admin";

export async function POST(request: Request) {
  const authHeader = request.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return NextResponse.json(
      { error: "مطلوب رمز مصادقة Firebase صالح." },
      { status: 401 }
    );
  }

  const adminAuth = getAdminAuth();
  const db = getAdminFirestore();
  if (!adminAuth || !db) {
    return NextResponse.json(
      { error: "Firebase Admin غير مهيأ على الخادم." },
      { status: 500 }
    );
  }

  let decoded;
  try {
    decoded = await adminAuth.verifyIdToken(authHeader.slice(7).trim());
  } catch {
    return NextResponse.json(
      { error: "رمز المصادقة غير صالح أو منتهي الصلاحية." },
      { status: 401 }
    );
  }

  const provider = decoded.firebase?.sign_in_provider;
  if (provider === "anonymous") {
    return NextResponse.json(
      { error: "يجب تسجيل الدخول بحساب مسجّل لتوثيق المساهمات." },
      { status: 403 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    body = {};
  }

  const deviceId =
    typeof body.deviceId === "string" ? body.deviceId.trim().slice(0, 128) : "";
  const legacyDeviceId =
    typeof body.legacyDeviceId === "string"
      ? body.legacyDeviceId.trim().slice(0, 128)
      : "";
  const previousAnonymousUid =
    typeof body.previousAnonymousUid === "string"
      ? body.previousAnonymousUid.trim().slice(0, 128)
      : "";
  const requestedName =
    typeof body.displayName === "string"
      ? body.displayName.trim().slice(0, 80)
      : "";

  const verifiedUid = decoded.uid;

  // Reject history attribution if this device or account is currently banned
  const nowMs = Date.now();
  const isDocBanned = (data: FirebaseFirestore.DocumentData | undefined): boolean => {
    if (!data) return false;
    if (data.isBanned === true) return true;
    const until = data.bannedUntil;
    if (until && typeof until.toMillis === "function") {
      return until.toMillis() > nowMs;
    }
    return false;
  };

  const [deviceSnap, userSnap] = await Promise.all([
    deviceId ? db.collection("devices").doc(deviceId).get() : Promise.resolve(null),
    db.collection("users").doc(verifiedUid).get(),
  ]);

  if (isDocBanned(deviceSnap?.data()) || isDocBanned(userSnap.data())) {
    return NextResponse.json(
      { error: "هذا الجهاز أو الحساب محظور حالياً لمخالفة سياسات إطعام." },
      { status: 403 }
    );
  }

  const verifiedEmail =
    typeof decoded.email === "string" ? decoded.email.trim() : "";
  const resolvedDisplayName =
    requestedName ||
    (typeof decoded.name === "string" ? decoded.name.trim() : "") ||
    (verifiedEmail ? verifiedEmail.split("@")[0] : "");

  // Collect all candidate food items from this device, previous anonymous session, or current UID
  const queries = [
    db
      .collection("food_items")
      .where("donorUid", "==", verifiedUid)
      .limit(100)
      .get(),
  ];

  if (deviceId) {
    queries.push(
      db
        .collection("food_items")
        .where("donorDeviceId", "==", deviceId)
        .limit(100)
        .get()
    );
  }

  if (legacyDeviceId && legacyDeviceId !== deviceId) {
    queries.push(
      db
        .collection("food_items")
        .where("donorDeviceId", "==", legacyDeviceId)
        .limit(100)
        .get()
    );
  }

  if (
    previousAnonymousUid &&
    previousAnonymousUid !== verifiedUid &&
    previousAnonymousUid !== "local_preview_user"
  ) {
    queries.push(
      db
        .collection("food_items")
        .where("donorUid", "==", previousAnonymousUid)
        .limit(100)
        .get()
    );
  }

  const snapshots = await Promise.all(queries);
  const candidateDocs = new Map<
    string,
    FirebaseFirestore.QueryDocumentSnapshot
  >();
  for (const snap of snapshots) {
    for (const doc of snap.docs) {
      candidateDocs.set(doc.id, doc);
    }
  }

  const batch = db.batch();
  let attributedCount = 0;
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
      (resolvedDisplayName && !data.donorDisplayName);

    if (needsAttribution) {
      attributedCount += 1;
      batch.update(doc.ref, {
        donorUid: verifiedUid,
        donorHasAccount: true,
        ...(deviceId ? { donorDeviceId: deviceId } : {}),
        ...(verifiedEmail ? { donorEmail: verifiedEmail } : {}),
        ...(resolvedDisplayName ? { donorDisplayName: resolvedDisplayName } : {}),
        attributedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    }
  }

  // Sync device & verified user profile documents
  if (deviceId) {
    batch.set(
      db.collection("devices").doc(deviceId),
      {
        deviceId,
        uid: verifiedUid,
        hasAccount: true,
        ...(verifiedEmail ? { email: verifiedEmail } : {}),
        ...(resolvedDisplayName ? { donorDisplayName: resolvedDisplayName } : {}),
        publishedCount: totalUserMeals,
        lastActiveAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );

    // If this hw_ device already started a guest support chat, link their registered identity
    const supportChatRef = db.collection("support_chats").doc(deviceId);
    const supportChatSnap = await supportChatRef.get();
    if (supportChatSnap.exists) {
      batch.set(
        supportChatRef,
        {
          deviceId,
          userUid: verifiedUid,
          hasAccount: true,
          ...(verifiedEmail ? { userEmail: verifiedEmail } : {}),
          ...(resolvedDisplayName ? { userDisplayName: resolvedDisplayName } : {}),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
    }
  }

  batch.set(
    db.collection("users").doc(verifiedUid),
    {
      uid: verifiedUid,
      isAnonymous: false,
      ...(verifiedEmail ? { email: verifiedEmail } : {}),
      ...(resolvedDisplayName ? { displayName: resolvedDisplayName } : {}),
      ...(deviceId ? { lastDeviceId: deviceId } : {}),
      publishedCount: totalUserMeals,
      lastActiveAt: FieldValue.serverTimestamp(),
    },
    { merge: true }
  );

  await batch.commit();

  return NextResponse.json({
    ok: true,
    uid: verifiedUid,
    attributedCount,
    totalUserMeals,
  });
}
