import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import {
  getAdminFirestore,
  getAdminMessaging,
  verifyAdminRequest,
} from "@/lib/firebase/admin";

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
    radiusKm: 5,
    recipientUid: null,
    isRead: false,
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
  } catch {
    pushSent = false;
  }

  return NextResponse.json({ id: docRef.id, pushSent, topic }, { status: 201 });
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
  return NextResponse.json({ ok: true });
}
