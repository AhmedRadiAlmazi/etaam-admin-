import { NextResponse } from "next/server";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { getAdminFirestore, verifyAdminRequest } from "@/lib/firebase/admin";
import { logAdminAction } from "@/lib/services/audit-log.service";

export async function POST(request: Request) {
  const admin = await verifyAdminRequest(request.headers.get("authorization"));
  if (!admin) {
    return NextResponse.json({ error: "غير مصرح لك بهذه العملية" }, { status: 401 });
  }

  const db = getAdminFirestore();
  if (!db) {
    return NextResponse.json({ error: "Firebase Admin SDK غير مهيأ" }, { status: 503 });
  }

  const body = (await request.json()) as Record<string, unknown>;
  const deviceId =
    typeof body.deviceId === "string" ? body.deviceId.trim().slice(0, 128) : "";
  const extraDeviceIds = Array.isArray(body.deviceIds)
    ? body.deviceIds
        .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
        .map((v) => v.trim().slice(0, 128))
    : [];
  const targetDeviceIds = Array.from(
    new Set([deviceId, ...extraDeviceIds].filter(Boolean))
  );
  let uid = typeof body.uid === "string" ? body.uid.trim().slice(0, 128) : "";

  if (!uid && deviceId) {
    const devSnap = await db.collection("devices").doc(deviceId).get();
    const storedUid = devSnap.data()?.uid;
    if (typeof storedUid === "string" && storedUid.trim().length > 0) {
      uid = storedUid.trim();
    }
  }
  const action = body.action === "unban" ? "unban" : "ban";
  const durationHoursRaw = body.durationHours;
  const durationHours =
    typeof durationHoursRaw === "number" &&
    Number.isFinite(durationHoursRaw) &&
    durationHoursRaw > 0
      ? Math.min(durationHoursRaw, 24 * 365)
      : null;
  const reason =
    typeof body.reason === "string" && body.reason.trim().length > 0
      ? body.reason.trim().slice(0, 240)
      : "مخالفة سياسات وقوانين منصة إطعام";

  if (!deviceId && !uid) {
    return NextResponse.json(
      { error: "يجب تحديد معرف الجهاز أو المستخدم أولاً" },
      { status: 400 }
    );
  }

  const batch = db.batch();

  if (action === "unban") {
    const clearPayload = {
      isBanned: false,
      bannedUntil: null,
      banReason: "",
      unbannedAt: FieldValue.serverTimestamp(),
      unbannedBy: admin.uid,
    };

    for (const devId of targetDeviceIds) {
      batch.set(db.collection("devices").doc(devId), clearPayload, {
        merge: true,
      });
    }
    if (uid) {
      batch.set(db.collection("users").doc(uid), clearPayload, { merge: true });
      batch.set(db.collection("notifications").doc(), {
        type: "account_unbanned",
        title: "✅ تم رفع الحظر عن جهازك",
        body: "تم رفع الحظر المؤقت بنجاح. يمكنك الآن العودة للمشاركة والنشر في منصة إطعام مع الالتزام بالسياسات 🌿.",
        recipientUid: uid,
        isRead: false,
        createdAt: FieldValue.serverTimestamp(),
      });
    }

    await batch.commit();

    await logAdminAction({
      admin,
      action: "update",
      resource: "user",
      resourceId: deviceId || uid,
      summary: `رفع الحظر عن الجهاز (${deviceId || uid})`,
    });

    return NextResponse.json({ ok: true, action: "unban" });
  }

  const isPermanent = durationHours === null;
  const bannedUntil = isPermanent
    ? null
    : Timestamp.fromMillis(Date.now() + durationHours * 60 * 60 * 1000);

  const banPayload = {
    isBanned: isPermanent,
    bannedUntil,
    banReason: reason,
    bannedAt: FieldValue.serverTimestamp(),
    bannedBy: admin.uid,
  };

  for (const devId of targetDeviceIds) {
    batch.set(db.collection("devices").doc(devId), banPayload, {
      merge: true,
    });
  }
  if (uid) {
    batch.set(db.collection("users").doc(uid), banPayload, { merge: true });

    const durationLabel = isPermanent
      ? "بشكل دائم"
      : durationHours >= 24
        ? `لمدة ${Math.round(durationHours / 24)} يوم`
        : `لمدة ${durationHours} ساعة`;

    batch.set(db.collection("notifications").doc(), {
      type: "account_banned",
      title: "⛔ تنبيه: تم حظر جهازك من النشر والتفاعل",
      body: `تم إيقاف صلاحية النشر والتفاعل على جهازك ${durationLabel} لمخالفة سياسات إطعام. السبب: ${reason}`,
      recipientUid: uid,
      isRead: false,
      createdAt: FieldValue.serverTimestamp(),
    });
  }

  await batch.commit();

  const durationSummary = isPermanent
    ? "دائم"
    : durationHours >= 24
      ? `${Math.round(durationHours / 24)} يوم`
      : `${durationHours} ساعة`;

  await logAdminAction({
    admin,
    action: "update",
    resource: "user",
    resourceId: deviceId || uid,
    summary: `حظر جهاز (${deviceId || uid}) — المدة: ${durationSummary} — السبب: ${reason}`,
  });

  return NextResponse.json({
    ok: true,
    action: "ban",
    isPermanent,
    bannedUntil: bannedUntil?.toDate().toISOString() ?? null,
  });
}
