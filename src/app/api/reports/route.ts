import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminFirestore, verifyAdminRequest } from "@/lib/firebase/admin";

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
  const hideFoodItem = Boolean(body.hideFoodItem);

  if (!id || !["open", "reviewed", "resolved", "dismissed"].includes(status)) {
    return NextResponse.json(
      { error: "بيانات البلاغ غير صالحة" },
      { status: 400 }
    );
  }

  const reportRef = db.collection("reports").doc(id);
  const reportSnap = await reportRef.get();
  if (!reportSnap.exists) {
    return NextResponse.json({ error: "البلاغ غير موجود" }, { status: 404 });
  }

  const batch = db.batch();
  batch.update(reportRef, {
    status,
    resolvedBy: admin.uid,
    resolvedAt: FieldValue.serverTimestamp(),
  });

  const foodItemId = reportSnap.data()?.foodItemId as string | undefined;
  if (hideFoodItem && foodItemId) {
    batch.update(db.collection("food_items").doc(foodItemId), {
      status: "expired",
      updatedAt: FieldValue.serverTimestamp(),
    });
  }

  await batch.commit();
  return NextResponse.json({ ok: true });
}
