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
  const notes = typeof body.notes === "string" ? body.notes.trim() : undefined;

  if (!id || id.includes("/") || (status && !["open", "reviewed", "resolved", "dismissed"].includes(status))) {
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
  const reportUpdates: Record<string, unknown> = {
    updatedAt: FieldValue.serverTimestamp(),
  };
  if (status) {
    reportUpdates.status = status;
    reportUpdates.resolvedBy = admin.uid;
    reportUpdates.resolvedAt = FieldValue.serverTimestamp();
  }
  if (notes !== undefined) {
    reportUpdates.notes = notes;
  }
  batch.update(reportRef, reportUpdates);

  const foodItemId = reportSnap.data()?.foodItemId as string | undefined;
  if (hideFoodItem && foodItemId && !foodItemId.includes("/")) {
    const foodRef = db.collection("food_items").doc(foodItemId);
    const foodSnap = await foodRef.get();
    if (foodSnap.exists) {
      const fData = foodSnap.data() ?? {};
      const wasAvailable = fData.status === "available" && fData.binCountSynced !== "expired";
      const binId = typeof fData.binId === "string" ? fData.binId.trim() : "";

      batch.update(foodRef, {
        status: "expired",
        expiredAt: FieldValue.serverTimestamp(),
        expirationProcessedAt: FieldValue.serverTimestamp(),
        binCountSynced: "expired",
        updatedAt: FieldValue.serverTimestamp(),
      });

      if (wasAvailable && binId && !binId.includes("/")) {
        const binRef = db.collection("bins").doc(binId);
        const binSnap = await binRef.get();
        if (binSnap.exists) {
          const currentCount = Number(binSnap.data()?.availableFoodCount ?? 0);
          batch.update(binRef, {
            availableFoodCount: Math.max(0, currentCount - 1),
            updatedAt: FieldValue.serverTimestamp(),
          });
        }
      }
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
  if (!id || id.includes("/")) {
    return NextResponse.json({ error: "معرف البلاغ غير صالح" }, { status: 400 });
  }

  await db.collection("reports").doc(id).delete();
  await logAdminAction({
    admin,
    action: "delete",
    resource: "report",
    resourceId: id,
    summary: `حذف البلاغ (${id})`,
  });
  return NextResponse.json({ ok: true });
}
