import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import {
  getAdminAuth,
  getAdminFirestore,
  getAdminMessaging,
} from "@/lib/firebase/admin";

type FoodEventType = "deposited" | "claimed";

async function adjustBinCount(
  db: FirebaseFirestore.Firestore,
  binId: string,
  delta: number
): Promise<void> {
  if (!binId || delta === 0) return;
  try {
    await db
      .collection("bins")
      .doc(binId)
      .update({
        availableFoodCount: FieldValue.increment(delta),
        updatedAt: FieldValue.serverTimestamp(),
      });
  } catch (err: unknown) {
    const code = (err as { code?: number | string })?.code;
    if (code === 5 || code === "not-found") {
      return;
    }
    throw err;
  }
}

/**
 * Spark-friendly replacement for the `onFoodItemStatusChanged` Cloud Function.
 * Called by the mobile app right after `confirmDeposit` or `confirmClaim`.
 * Fully idempotent: safe to retry without double-counting bins or duplicate pushes.
 */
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
      { status: 503 }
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

  const body = (await request.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  const foodItemId =
    typeof body?.foodItemId === "string" ? body.foodItemId.trim() : "";
  const event = body?.event as FoodEventType | undefined;

  if (
    !foodItemId ||
    foodItemId.includes("/") ||
    (event !== "deposited" && event !== "claimed")
  ) {
    return NextResponse.json({ error: "بيانات الطلب غير صالحة." }, { status: 400 });
  }

  const foodRef = db.collection("food_items").doc(foodItemId);

  if (event === "deposited") {
    let binId = "";
    let shouldIncrement = false;
    let foodData: FirebaseFirestore.DocumentData | null = null;

    await db.runTransaction(async (tx) => {
      const snap = await tx.get(foodRef);
      if (!snap.exists) return;
      const data = snap.data() ?? {};
      if (data.status !== "available" || data.donorUid !== decoded.uid) {
        return;
      }
      foodData = data;
      binId = typeof data.binId === "string" ? data.binId : "";
      if (data.binCountSynced !== "available") {
        shouldIncrement = true;
        tx.update(foodRef, { binCountSynced: "available" });
      }
    });

    if (!foodData) {
      return NextResponse.json(
        { error: "الوجبة غير موجودة أو غير مصرح بتحديثها." },
        { status: 404 }
      );
    }

    if (shouldIncrement && binId) {
      await adjustBinCount(db, binId, 1);
    }

    // Idempotent nearby notification + FCM topic push
    const data = foodData as Record<string, unknown>;
    const notifRef = db
      .collection("notifications")
      .doc(`food_available_${foodItemId}`);
    const geohash = typeof data.geohash === "string" ? data.geohash : "";
    const geohash5 = geohash.slice(0, 5);
    const title = "طعام جديد متاح بالقرب منك";
    const bodyText = `${data.title ?? "وجبة"} متاحة الآن في ${
      data.binName ?? "حاوية قريبة"
    }`;

    const settingsSnap = await db.collection("app_settings").doc("global").get();
    const rawRadius = settingsSnap.data()?.searchRadiusKm;
    const radiusKm =
      typeof rawRadius === "number" &&
      Number.isFinite(rawRadius) &&
      rawRadius > 0
        ? rawRadius
        : 5;

    let createdNotification = false;
    try {
      await notifRef.create({
        type: "new_food_nearby",
        title,
        body: bodyText,
        foodItemId,
        binId: binId || null,
        targetGeohashPrefix: geohash5 || null,
        radiusKm,
        recipientUid: null,
        isRead: false,
        isActive: true,
        createdAt: FieldValue.serverTimestamp(),
      });
      createdNotification = true;
    } catch (err: unknown) {
      const code = (err as { code?: number | string })?.code;
      if (code !== 6 && code !== "already-exists") {
        throw err;
      }
    }

    let pushSent = false;
    if (createdNotification && geohash5) {
      const messaging = getAdminMessaging();
      if (messaging) {
        try {
          await messaging.send({
            topic: `geo_${geohash5}`,
            notification: { title, body: bodyText },
            android: {
              priority: "high",
              notification: {
                channelId: "etaam_alerts",
                sound: "default",
                defaultVibrateTimings: true,
              },
            },
            data: {
              type: "new_food_nearby",
              foodItemId,
              binId,
            },
          });
          pushSent = true;
        } catch (err) {
          console.warn("FCM topic push failed:", err);
        }
      }
    }

    return NextResponse.json({
      ok: true,
      binIncremented: shouldIncrement,
      createdNotification,
      pushSent,
    });
  }

  // event === "claimed"
  let binId = "";
  let shouldDecrement = false;
  let found = false;

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(foodRef);
    if (!snap.exists) return;
    const data = snap.data() ?? {};
    if (data.status !== "claimed" || data.claimedByUid !== decoded.uid) {
      return;
    }
    found = true;
    binId = typeof data.binId === "string" ? data.binId : "";
    if (data.binCountSynced !== "claimed") {
      shouldDecrement = true;
      tx.update(foodRef, { binCountSynced: "claimed" });
    }
  });

  if (!found) {
    return NextResponse.json(
      { error: "الوجبة غير موجودة أو غير مستلمة من هذا المستخدم." },
      { status: 404 }
    );
  }

  if (shouldDecrement && binId) {
    await adjustBinCount(db, binId, -1);
  }

  return NextResponse.json({
    ok: true,
    binDecremented: shouldDecrement,
  });
}
