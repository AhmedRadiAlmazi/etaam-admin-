import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminFirestore, verifyAdminRequest } from "@/lib/firebase/admin";
import { logAdminAction } from "@/lib/services/audit-log.service";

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
    return NextResponse.json({ error: "معرف التقييم غير صالح" }, { status: 400 });
  }

  const ratingRef = db.collection("food_ratings").doc(id);
  const ratingSnap = await ratingRef.get();
  if (!ratingSnap.exists) {
    return NextResponse.json({ error: "التقييم غير موجود" }, { status: 404 });
  }

  const ratingData = ratingSnap.data() ?? {};
  const foodItemId = String(ratingData.foodItemId ?? "").trim();

  await ratingRef.delete();

  // Recalculate ratingCount & averageRating on the parent food_items document
  if (foodItemId && !foodItemId.includes("/")) {
    const remainingSnap = await db
      .collection("food_ratings")
      .where("foodItemId", "==", foodItemId)
      .get();

    let sum = 0;
    let count = 0;
    for (const doc of remainingSnap.docs) {
      const val = Number(doc.data()?.rating ?? 0);
      if (Number.isFinite(val) && val > 0) {
        sum += val;
        count += 1;
      }
    }

    const foodRef = db.collection("food_items").doc(foodItemId);
    const foodSnap = await foodRef.get();
    if (foodSnap.exists) {
      await foodRef.update({
        ratingCount: count,
        averageRating: count > 0 ? Number((sum / count).toFixed(2)) : 0,
        updatedAt: FieldValue.serverTimestamp(),
      });
    }
  }

  await logAdminAction({
    admin,
    action: "delete",
    resource: "food",
    resourceId: id,
    summary: `حذف تقييم (${id}) وإعادة احتساب متوسط التقييم للوجبة (${foodItemId || "—"})`,
  });

  return NextResponse.json({ ok: true });
}
