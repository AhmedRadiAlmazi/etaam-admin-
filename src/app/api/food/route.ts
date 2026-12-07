import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import {
  getAdminFirestore,
  getAdminMessaging,
  verifyAdminRequest,
} from "@/lib/firebase/admin";
import { logAdminAction } from "@/lib/services/audit-log.service";

const ALLOWED_STATUSES = [
  "pending_deposit",
  "available",
  "claimed",
  "expired",
  "reported",
  "deleted",
];

export async function PATCH(request: Request) {
  const admin = await verifyAdminRequest(request.headers.get("authorization"));
  if (!admin) {
    return NextResponse.json({ error: "غير مصرح لك بهذه العملية" }, { status: 401 });
  }
  const db = getAdminFirestore();
  if (!db) {
    return NextResponse.json({ error: "Firebase Admin SDK غير مهيأ" }, { status: 503 });
  }

  const body = (await request.json()) as Record<string, unknown>;
  const id = typeof body.id === "string" ? body.id.trim() : "";
  const status = typeof body.status === "string" ? body.status.trim() : "";

  if (!id || !ALLOWED_STATUSES.includes(status)) {
    return NextResponse.json(
      { error: "معرف الإعلان أو الحالة غير صالحة" },
      { status: 400 }
    );
  }

  await db.collection("food_items").doc(id).update({
    status,
    updatedAt: FieldValue.serverTimestamp(),
  });

  await logAdminAction({
    admin,
    action: "update",
    resource: "food",
    resourceId: id,
    summary: `تغيير حالة إعلان الطعام (${id}) إلى ${status}`,
  });

  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
  const admin = await verifyAdminRequest(request.headers.get("authorization"));
  if (!admin) {
    return NextResponse.json({ error: "غير مصرح لك بهذه العملية" }, { status: 401 });
  }

  const db = getAdminFirestore();
  if (!db) {
    return NextResponse.json({ error: "Firebase Admin SDK غير مهيأ" }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id")?.trim() ?? "";
  const permanent = searchParams.get("permanent") === "true";
  if (!id || id.includes("/")) {
    return NextResponse.json({ error: "معرف الإعلان غير صالح" }, { status: 400 });
  }

  const foodRef = db.collection("food_items").doc(id);
  const snap = await foodRef.get();
  if (!snap.exists) {
    return NextResponse.json({ error: "الإعلان غير موجود" }, { status: 404 });
  }

  const data = snap.data() ?? {};
  const title = String(data.title ?? id);
  const binId = typeof data.binId === "string" ? data.binId : "";
  const donorUid = typeof data.donorUid === "string" ? data.donorUid.trim() : "";
  const wasAvailable = data.status === "available";
  const alreadyDeleted = data.status === "deleted";

  if (permanent) {
    await foodRef.delete();
  } else {
    await foodRef.update({
      status: "deleted",
      deletedAt: FieldValue.serverTimestamp(),
      deletedBy: admin.uid,
      updatedAt: FieldValue.serverTimestamp(),
    });
  }

  // Keep bin counter accurate even on Firebase Spark (free) plan without Cloud Functions
  if (wasAvailable && binId && !binId.includes("/")) {
    const binRef = db.collection("bins").doc(binId);
    await db
      .runTransaction(async (tx) => {
        const binSnap = await tx.get(binRef);
        if (!binSnap.exists) return;
        const current = Number(binSnap.data()?.availableFoodCount ?? 0);
        tx.update(binRef, {
          availableFoodCount: Math.max(0, current - 1),
          updatedAt: FieldValue.serverTimestamp(),
        });
      })
      .catch(() => null);
  }

  // Send targeted DANGER violation warning notification (in-app Firestore + direct FCM push)
  let warningSent = false;
  let pushSent = false;
  if (!permanent && !alreadyDeleted && donorUid && donorUid !== "local_preview_user") {
    const warnTitle = "تحذير مخالفة: تم حذف منشورك";
    const warnBody = `تم حذف منشورك «${title}» لمخالفته سياسات وقوانين منصة إطعام. يُرجى الالتزام بنشر الأطعمة الحقيقية فقط، وفي حال تكرار المخالفة سيتم حظرك نهائياً من التطبيق.`;

    try {
      const notifRef = await db.collection("notifications").add({
        type: "violation_warning",
        severity: "danger",
        title: warnTitle,
        body: warnBody,
        foodItemId: id,
        binId: binId || null,
        targetGeohashPrefix: null,
        radiusKm: 0,
        recipientUid: donorUid,
        isRead: false,
        createdAt: FieldValue.serverTimestamp(),
        createdBy: admin.uid,
      });
      warningSent = true;

      const userSnap = await db.collection("users").doc(donorUid).get();
      const fcmToken = userSnap.data()?.fcmToken;
      const messaging = getAdminMessaging();

      if (typeof fcmToken === "string" && fcmToken.trim() && messaging) {
        await messaging.send({
          token: fcmToken.trim(),
          notification: {
            title: warnTitle,
            body: warnBody,
          },
          android: {
            priority: "high",
            notification: {
              channelId: "etaam_alerts",
              color: "#DC2626",
              sound: "default",
              defaultVibrateTimings: true,
            },
          },
          apns: {
            payload: {
              aps: {
                sound: "default",
                badge: 1,
              },
            },
          },
          data: {
            type: "violation_warning",
            severity: "danger",
            title: warnTitle,
            body: warnBody,
            notificationId: notifRef.id,
          },
        });
        pushSent = true;
      }
    } catch (err) {
      console.warn("[api/food DELETE] Failed to send publisher warning:", err);
    }
  }

  await logAdminAction({
    admin,
    action: "delete",
    resource: "food",
    resourceId: id,
    summary: permanent
      ? `حذف نهائي لمنشور طعام من الأرشيف: ${title}`
      : `نقل منشور مخالف إلى المحذوفات: ${title}${warningSent ? " (تم إرسال تحذير خطر للناشر)" : ""}`,
  });

  return NextResponse.json({ ok: true, permanent, warningSent, pushSent });
}
