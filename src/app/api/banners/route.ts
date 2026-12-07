import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminFirestore, verifyAdminRequest } from "@/lib/firebase/admin";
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
  const badge = typeof body.badge === "string" ? body.badge.trim() : "";
  const imageUrl = typeof body.imageUrl === "string" ? body.imageUrl.trim() : "";
  if (imageUrl && !/^https:\/\/|^data:image\/(jpeg|png|webp);base64,/i.test(imageUrl)) {
    return NextResponse.json(
      { error: "رابط الصورة يجب أن يبدأ بـ https://" },
      { status: 400 }
    );
  }
  const colorTheme =
    body.colorTheme === "cyan" || body.colorTheme === "amber"
      ? body.colorTheme
      : "emerald";
  const sortOrder = Number.isFinite(Number(body.sortOrder))
    ? Number(body.sortOrder)
    : 1;

  if (title.length < 2 || messageBody.length < 3) {
    return NextResponse.json(
      { error: "عنوان البنر ونصه مطلوبان" },
      { status: 400 }
    );
  }

  const docRef = await db.collection("app_banners").add({
    title,
    body: messageBody,
    badge,
    colorTheme,
    imageUrl,
    sortOrder,
    isActive: true,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
    createdBy: admin.uid,
  });

  await logAdminAction({
    admin,
    action: "create",
    resource: "banner",
    resourceId: docRef.id,
    summary: `إضافة بنر جديد: ${title}`,
  });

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
  if (!id || id.includes("/")) {
    return NextResponse.json({ error: "معرف البنر غير صالح" }, { status: 400 });
  }

  const updates: Record<string, unknown> = {
    updatedAt: FieldValue.serverTimestamp(),
  };
  if (typeof body.isActive === "boolean") updates.isActive = body.isActive;
  if (typeof body.title === "string" && body.title.trim().length >= 2) {
    updates.title = body.title.trim();
  }
  if (typeof body.body === "string") updates.body = body.body.trim();
  if (typeof body.badge === "string") updates.badge = body.badge.trim();
  if (typeof body.imageUrl === "string") {
    const trimmedUrl = body.imageUrl.trim();
    if (trimmedUrl && !/^https:\/\/|^data:image\/(jpeg|png|webp);base64,/i.test(trimmedUrl)) {
      return NextResponse.json(
        { error: "رابط الصورة يجب أن يبدأ بـ https://" },
        { status: 400 }
      );
    }
    updates.imageUrl = trimmedUrl;
  }
  if (body.sortOrder !== undefined && Number.isFinite(Number(body.sortOrder))) {
    updates.sortOrder = Number(body.sortOrder);
  }
  if (
    body.colorTheme === "emerald" ||
    body.colorTheme === "cyan" ||
    body.colorTheme === "amber"
  ) {
    updates.colorTheme = body.colorTheme;
  }

  await db.collection("app_banners").doc(id).update(updates);
  await logAdminAction({
    admin,
    action: "update",
    resource: "banner",
    resourceId: id,
    summary: `تعديل البنر (${id})`,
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
    return NextResponse.json({ error: "معرف البنر مطلوب" }, { status: 400 });
  }

  await db.collection("app_banners").doc(id).delete();
  await logAdminAction({
    admin,
    action: "delete",
    resource: "banner",
    resourceId: id,
    summary: `حذف البنر (${id})`,
  });
  return NextResponse.json({ ok: true });
}
