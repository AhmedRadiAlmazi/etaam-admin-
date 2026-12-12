import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminAuth, getAdminFirestore } from "@/lib/firebase/admin";

/**
 * Spark-friendly replacement for the `onReportCreated` Cloud Function.
 * Idempotently increments `food_items.reportCount` for the caller's report
 * (`reports/{foodItemId}_{uid}`) and auto-transitions status to `reported`
 * once `autoReportThreshold` is reached.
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

  if (!foodItemId || foodItemId.includes("/")) {
    return NextResponse.json({ error: "معرف الوجبة غير صالح." }, { status: 400 });
  }

  const settingsSnap = await db.collection("app_settings").doc("global").get();
  const rawThreshold = settingsSnap.data()?.autoReportThreshold;
  const threshold =
    typeof rawThreshold === "number" &&
    Number.isFinite(rawThreshold) &&
    rawThreshold > 0
      ? rawThreshold
      : 2;

  const reportRef = db
    .collection("reports")
    .doc(`${foodItemId}_${decoded.uid}`);
  const foodRef = db.collection("food_items").doc(foodItemId);

  let processed = false;
  let transitionedToReported = false;
  let binIdToDecrement = "";

  await db.runTransaction(async (tx) => {
    const [reportSnap, foodSnap] = await Promise.all([
      tx.get(reportRef),
      tx.get(foodRef),
    ]);

    if (!reportSnap.exists || reportSnap.data()?.processedAt) {
      return;
    }

    const now = FieldValue.serverTimestamp();
    tx.update(reportRef, { processedAt: now });
    processed = true;

    if (!foodSnap.exists) return;

    const data = foodSnap.data() ?? {};
    const nextCount = ((data.reportCount as number | undefined) ?? 0) + 1;
    const updates: Record<string, unknown> = {
      reportCount: nextCount,
      updatedAt: now,
    };

    if (data.status === "available" && nextCount >= threshold) {
      updates.status = "reported";
      if (data.binCountSynced !== "reported") {
        updates.binCountSynced = "reported";
        binIdToDecrement = typeof data.binId === "string" ? data.binId : "";
      }
      transitionedToReported = true;
    }

    tx.update(foodRef, updates);
  });

  if (binIdToDecrement) {
    try {
      await db
        .collection("bins")
        .doc(binIdToDecrement)
        .update({
          availableFoodCount: FieldValue.increment(-1),
          updatedAt: FieldValue.serverTimestamp(),
        });
    } catch (err: unknown) {
      const code = (err as { code?: number | string })?.code;
      if (code !== 5 && code !== "not-found") {
        throw err;
      }
    }
  }

  return NextResponse.json({
    ok: true,
    processed,
    transitionedToReported,
  });
}
