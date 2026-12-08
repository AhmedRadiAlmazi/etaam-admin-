import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminFirestore, verifyAdminRequest } from "@/lib/firebase/admin";
import { ADMIN_CACHE_TAGS } from "@/lib/services/admin-data.service";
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
  const nameAr = typeof body.nameAr === "string" ? body.nameAr.trim() : "";
  const nameEn = typeof body.nameEn === "string" ? body.nameEn.trim() : "";
  const expiryMinutes = Number(body.defaultExpiryMinutes);

  if (nameAr.length < 2 || !Number.isFinite(expiryMinutes) || expiryMinutes < 30) {
    return NextResponse.json(
      { error: "اسم التصنيف ومدة الصلاحية (30 دقيقة على الأقل) مطلوبان" },
      { status: 400 }
    );
  }

  const docRef = await db.collection("food_categories").add({
    nameAr,
    nameEn: nameEn || nameAr,
    icon: typeof body.icon === "string" && body.icon.trim() ? body.icon.trim() : "restaurant",
    requiresCooling: Boolean(body.requiresCooling),
    defaultExpiryMinutes: Math.round(expiryMinutes),
    safetyGuidelinesAr:
      typeof body.safetyGuidelinesAr === "string"
        ? body.safetyGuidelinesAr.trim()
        : "",
    sortOrder: Number.isFinite(Number(body.sortOrder)) ? Number(body.sortOrder) : 50,
    isActive: true,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  await logAdminAction({
    admin,
    action: "create",
    resource: "category",
    resourceId: docRef.id,
    summary: `إضافة تصنيف طعام جديد: ${nameAr}`,
  });

  revalidateTag(ADMIN_CACHE_TAGS.categories);
  return NextResponse.json({ id: docRef.id }, { status: 201 });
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

  const body = (await request.json()) as Record<string, unknown>;
  const id = typeof body.id === "string" ? body.id.trim() : "";
  if (!id) {
    return NextResponse.json({ error: "معرف التصنيف مطلوب" }, { status: 400 });
  }

  const updates: Record<string, unknown> = {
    updatedAt: FieldValue.serverTimestamp(),
  };

  if (typeof body.nameAr === "string" && body.nameAr.trim().length >= 2) {
    updates.nameAr = body.nameAr.trim();
  }
  if (typeof body.nameEn === "string") {
    updates.nameEn = body.nameEn.trim();
  }
  if (typeof body.requiresCooling === "boolean") {
    updates.requiresCooling = body.requiresCooling;
  }
  if (typeof body.isActive === "boolean") {
    updates.isActive = body.isActive;
  }
  if (body.defaultExpiryMinutes !== undefined) {
    const mins = Number(body.defaultExpiryMinutes);
    if (Number.isFinite(mins) && mins >= 30) {
      updates.defaultExpiryMinutes = Math.round(mins);
    }
  }
  if (typeof body.safetyGuidelinesAr === "string") {
    updates.safetyGuidelinesAr = body.safetyGuidelinesAr.trim();
  }

  await db.collection("food_categories").doc(id).update(updates);
  await logAdminAction({
    admin,
    action: "update",
    resource: "category",
    resourceId: id,
    summary: `تحديث تصنيف الطعام (${typeof updates.nameAr === "string" ? updates.nameAr : id})`,
  });
  revalidateTag(ADMIN_CACHE_TAGS.categories);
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
    return NextResponse.json({ error: "معرف التصنيف مطلوب" }, { status: 400 });
  }

  const docRef = db.collection("food_categories").doc(id);
  const snap = await docRef.get();
  const catName =
    snap.exists && typeof snap.data()?.nameAr === "string"
      ? (snap.data()?.nameAr as string)
      : id;

  await docRef.delete();
  await logAdminAction({
    admin,
    action: "delete",
    resource: "category",
    resourceId: id,
    summary: `حذف تصنيف الطعام (${catName})`,
  });

  revalidateTag(ADMIN_CACHE_TAGS.categories);
  return NextResponse.json({ ok: true });
}
