import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import {
  getAdminFirestore,
  getAdminMessaging,
  verifyAdminRequest,
} from "@/lib/firebase/admin";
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
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const messageBody = typeof body.body === "string" ? body.body.trim() : "";
  const type =
    body.type === "new_food_nearby" || body.type === "food_expiring"
      ? body.type
      : "system";
  const binId =
    typeof body.binId === "string" && body.binId.trim() ? body.binId.trim() : null;

  if (title.length < 2 || messageBody.length < 3) {
    return NextResponse.json(
      { error: "عنوان الإشعار ونصه مطلوبان" },
      { status: 400 }
    );
  }

  if (!binId && admin.role !== "super_admin") {
    return NextResponse.json(
      { error: "إرسال الإشعارات العامة لجميع المستخدمين متاح للمدير العام فقط." },
      { status: 403 }
    );
  }

  const settingsSnap = await db.collection("app_settings").doc("global").get();
  const rawRadius = settingsSnap.data()?.searchRadiusKm;
  const radiusKm =
    typeof rawRadius === "number" && Number.isFinite(rawRadius) && rawRadius > 0
      ? rawRadius
      : 5;

  let targetGeohashPrefix: string | null = null;
  if (binId) {
    const binSnap = await db.collection("bins").doc(binId).get();
    const gh = binSnap.data()?.geohash as string | undefined;
    if (gh) targetGeohashPrefix = gh.slice(0, 5);
  }

  const docRef = await db.collection("notifications").add({
    type,
    title,
    body: messageBody,
    foodItemId: null,
    binId,
    targetGeohashPrefix,
    radiusKm,
    recipientUid: null,
    isRead: false,
    isActive: true,
    createdAt: FieldValue.serverTimestamp(),
    createdBy: admin.uid,
  });

  // Send high-priority FCM push to either the area topic or all users (`etaam_all`)
  let pushSent = false;
  const topic = targetGeohashPrefix ? `geo_${targetGeohashPrefix}` : "etaam_all";
  try {
    const messaging = getAdminMessaging();
    if (messaging) {
      await messaging.send({
        topic,
        notification: {
          title,
          body: messageBody,
        },
        android: {
          priority: "high",
          notification: {
            channelId: "etaam_alerts",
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
          type,
          title,
          body: messageBody,
          notificationId: docRef.id,
        },
      });
      pushSent = true;
    }
  } catch (err) {
    console.warn("FCM push broadcast failed:", err);
    pushSent = false;
  }

  await logAdminAction({
    admin,
    action: "broadcast",
    resource: "notification",
    resourceId: docRef.id,
    summary: `إرسال إشعار "${title}" (${topic})`,
  });

  return NextResponse.json({ id: docRef.id, pushSent, topic }, { status: 201 });
}

export async function PATCH(request: Request) {
  const admin = await verifyAdminRequest(request.headers.get("authorization"));
  if (!admin) {
    return NextResponse.json({ error: "غير مصرح لك بهذه العملية" }, { status: 401 });
  }

  const db = getAdminFirestore();
  if (!db) {
    return NextResponse.json({ error: "Firebase Admin SDK غير مهيأ" }, { status: 503 });
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) {
    return NextResponse.json({ error: "صيغة الطلب غير صالحة" }, { status: 400 });
  }
  const id = typeof body.id === "string" ? body.id.trim() : "";
  if (!id || id.includes("/")) {
    return NextResponse.json({ error: "معرف الإشعار غير صالح" }, { status: 400 });
  }

  const updates: Record<string, unknown> = {
    updatedAt: FieldValue.serverTimestamp(),
  };
  if (typeof body.title === "string" && body.title.trim().length >= 2) {
    updates.title = body.title.trim();
  }
  if (typeof body.body === "string" && body.body.trim().length >= 3) {
    updates.body = body.body.trim();
  }
  if (typeof body.isActive === "boolean") {
    updates.isActive = body.isActive;
  }

  await db.collection("notifications").doc(id).update(updates);
  await logAdminAction({
    admin,
    action: "update",
    resource: "notification",
    resourceId: id,
    summary:
      typeof body.isActive === "boolean"
        ? `${body.isActive ? "إظهار" : "إيقاف وإخفاء"} الإشعار (${id})`
        : `تعديل نص الإشعار (${id})`,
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
  const id = searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json({ error: "معرف الإشعار مطلوب" }, { status: 400 });
  }

  await db.collection("notifications").doc(id).delete();
  await logAdminAction({
    admin,
    action: "delete",
    resource: "notification",
    resourceId: id,
    summary: `حذف الإشعار (${id})`,
  });
  return NextResponse.json({ ok: true });
}
