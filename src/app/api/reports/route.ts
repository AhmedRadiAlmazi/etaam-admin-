import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminFirestore, verifyAdminRequest } from "@/lib/firebase/admin";
import { logAdminAction } from "@/lib/services/audit-log.service";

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
  const status = typeof body.status === "string" ? body.status.trim() : "";
  const hideFoodItem = Boolean(body.hideFoodItem);

  if (!id || id.includes("/") || !["open", "reviewed", "resolved", "dismissed"].includes(status)) {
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
  if (hideFoodItem && foodItemId && !foodItemId.includes("/")) {
    const foodRef = db.collection("food_items").doc(foodItemId);
    const foodSnap = await foodRef.get();
    if (foodSnap.exists) {
      batch.update(foodRef, {
        status: "expired",
        updatedAt: FieldValue.serverTimestamp(),
      });
    }
  }

  await batch.commit();
  await logAdminAction({
    admin,
    action: "resolve",
    resource: "report",
    resourceId: id,
    summary: `تحديث البلاغ (${id}) إلى ${status}${hideFoodItem ? " مع إخفاء الوجبة" : ""}`,
  });
  return NextResponse.json({ ok: true });
}
