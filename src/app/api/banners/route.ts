import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminFirestore, verifyAdminRequest } from "@/lib/firebase/admin";
import { logAdminAction } from "@/lib/services/audit-log.service";
import { deleteR2ByStorageRef, parseR2StorageRef } from "@/lib/storage/r2.client";

const SAFE_EXTERNAL_URL_RE = /^https?:\/\/.+/i;

function parseOptionalCoord(
  raw: unknown,
  min: number,
  max: number
): { value: number | null; valid: boolean } {
  if (raw === undefined || raw === null || raw === "") {
    return { value: null, valid: true };
  }
  const num = Number(raw);
  if (!Number.isFinite(num) || num < min || num > max) {
    return { value: null, valid: false };
  }
  return { value: num, valid: true };
}

function parseAdFields(body: Record<string, unknown>, isPatch: boolean): {
  fields: Record<string, unknown>;
  error: string | null;
} {
  const fields: Record<string, unknown> = {};

  if (!isPatch || body.isAd !== undefined) {
    fields.isAd = body.isAd === true;
  }
  if (!isPatch || typeof body.advertiserName === "string") {
    fields.advertiserName =
      typeof body.advertiserName === "string"
        ? body.advertiserName.trim().slice(0, 120)
        : "";
  }
  if (!isPatch || typeof body.details === "string") {
    fields.details =
      typeof body.details === "string" ? body.details.trim().slice(0, 2000) : "";
  }
  if (!isPatch || typeof body.locationText === "string") {
    fields.locationText =
      typeof body.locationText === "string"
        ? body.locationText.trim().slice(0, 250)
        : "";
  }
  if (!isPatch || typeof body.whatsapp === "string") {
    fields.whatsapp =
      typeof body.whatsapp === "string"
        ? body.whatsapp.trim().slice(0, 32)
        : "";
  }
  if (!isPatch || typeof body.phone === "string") {
    fields.phone =
      typeof body.phone === "string" ? body.phone.trim().slice(0, 32) : "";
  }
  if (!isPatch || typeof body.actionUrl === "string") {
    const trimmedActionUrl =
      typeof body.actionUrl === "string" ? body.actionUrl.trim() : "";
    if (trimmedActionUrl && !SAFE_EXTERNAL_URL_RE.test(trimmedActionUrl)) {
      return {
        fields: {},
        error: "الرابط الخارجي يجب أن يبدأ بـ https:// أو http://",
      };
    }
    fields.actionUrl = trimmedActionUrl.slice(0, 500);
  }
  if (!isPatch || typeof body.actionLabel === "string") {
    fields.actionLabel =
      typeof body.actionLabel === "string"
        ? body.actionLabel.trim().slice(0, 60)
        : "";
  }

  const hasLat = !isPatch || body.latitude !== undefined;
  const hasLng = !isPatch || body.longitude !== undefined;
  if (hasLat || hasLng) {
    const latRes = parseOptionalCoord(body.latitude, -90, 90);
    const lngRes = parseOptionalCoord(body.longitude, -180, 180);
    if (!latRes.valid || !lngRes.valid) {
      return {
        fields: {},
        error: "إحداثيات الموقع غير صالحة (خط العرض -90..90، خط الطول -180..180).",
      };
    }
    if ((latRes.value === null) !== (lngRes.value === null)) {
      return {
        fields: {},
        error: "يرجى إدخال خط العرض وخط الطول معاً أو تركهما فارغين.",
      };
    }
    fields.latitude = latRes.value;
    fields.longitude = lngRes.value;
  }

  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  const hasStart = !isPatch || body.startAt !== undefined;
  const hasEnd = !isPatch || body.endAt !== undefined;
  let parsedStart: string | null | undefined;
  let parsedEnd: string | null | undefined;

  if (hasStart) {
    const raw = typeof body.startAt === "string" ? body.startAt.trim() : "";
    if (!raw) parsedStart = null;
    else if (!DATE_RE.test(raw)) {
      return { fields: {}, error: "تاريخ بداية الحملة غير صالح (YYYY-MM-DD)." };
    } else parsedStart = raw;
    fields.startAt = parsedStart;
  }
  if (hasEnd) {
    const raw = typeof body.endAt === "string" ? body.endAt.trim() : "";
    if (!raw) parsedEnd = null;
    else if (!DATE_RE.test(raw)) {
      return { fields: {}, error: "تاريخ نهاية الحملة غير صالح (YYYY-MM-DD)." };
    } else parsedEnd = raw;
    fields.endAt = parsedEnd;
  }
  if (parsedStart && parsedEnd && parsedEnd < parsedStart) {
    return {
      fields: {},
      error: "تاريخ نهاية الحملة يجب أن يكون بعد تاريخ البداية أو مساوياً له.",
    };
  }

  return { fields, error: null };
}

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
  const imagePath = typeof body.imagePath === "string" ? body.imagePath.trim() : "";
  const uploadId = typeof body.uploadId === "string" ? body.uploadId.trim() : "";
  if (imageUrl && !/^https:\/\//i.test(imageUrl)) {
    return NextResponse.json(
      { error: "رابط الصورة يجب أن يبدأ بـ https://" },
      { status: 400 }
    );
  }
  const adParsed = parseAdFields(body, false);
  if (adParsed.error) {
    return NextResponse.json({ error: adParsed.error }, { status: 400 });
  }
  const colorTheme =
    body.colorTheme === "cyan" || body.colorTheme === "amber"
      ? body.colorTheme
      : "emerald";
  const imageFit =
    body.imageFit === "indigo" || body.imageFit === "cover"
      ? body.imageFit
      : "blur";
  const sortOrder = Number.isFinite(Number(body.sortOrder))
    ? Number(body.sortOrder)
    : 1;

  if (!imageUrl && (title.length < 2 || messageBody.length < 3)) {
    return NextResponse.json(
      { error: "عنوان البنر ونصه مطلوبان للبنر النصي (أو أضف صورة للبنر)." },
      { status: 400 }
    );
  }

  const docRef = await db.collection("app_banners").add({
    title,
    body: messageBody,
    badge,
    colorTheme,
    imageUrl,
    imageFit,
    ...(imagePath && parseR2StorageRef(imagePath) ? { imagePath } : {}),
    ...adParsed.fields,
    impressionsCount: 0,
    clicksCount: 0,
    whatsappClicks: 0,
    phoneClicks: 0,
    mapClicks: 0,
    linkClicks: 0,
    postContractImpressions: 0,
    postContractClicks: 0,
    sortOrder,
    isActive: true,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
    createdBy: admin.uid,
  });

  if (uploadId && /^[a-zA-Z0-9_-]{8,64}$/.test(uploadId)) {
    await db
      .collection("media_uploads")
      .doc(uploadId)
      .update({
        status: "attached",
        linkedDocPath: `app_banners/${docRef.id}`,
        updatedAt: FieldValue.serverTimestamp(),
      })
      .catch(() => undefined);
  }

  await logAdminAction({
    admin,
    action: "create",
    resource: "banner",
    resourceId: docRef.id,
    summary: `إضافة بنر جديد: ${title || String(adParsed.fields.advertiserName || "") || "بنر صورة"}`,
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

  const adParsed = parseAdFields(body, true);
  if (adParsed.error) {
    return NextResponse.json({ error: adParsed.error }, { status: 400 });
  }

  const updates: Record<string, unknown> = {
    ...adParsed.fields,
    updatedAt: FieldValue.serverTimestamp(),
  };
  if (typeof body.isActive === "boolean") updates.isActive = body.isActive;
  if (typeof body.title === "string") {
    const trimmedTitle = body.title.trim();
    if (trimmedTitle.length === 0 || trimmedTitle.length >= 2) {
      updates.title = trimmedTitle;
    }
  }
  if (typeof body.body === "string") updates.body = body.body.trim();
  if (typeof body.badge === "string") updates.badge = body.badge.trim();
  if (typeof body.imageUrl === "string") {
    const trimmedUrl = body.imageUrl.trim();
    if (trimmedUrl && !/^https:\/\//i.test(trimmedUrl)) {
      return NextResponse.json(
        { error: "رابط الصورة يجب أن يبدأ بـ https://" },
        { status: 400 }
      );
    }
    updates.imageUrl = trimmedUrl;
  }
  const nextImagePath =
    typeof body.imagePath === "string" ? body.imagePath.trim() : undefined;
  if (nextImagePath !== undefined) {
    updates.imagePath = nextImagePath && parseR2StorageRef(nextImagePath) ? nextImagePath : "";
  }
  const uploadId = typeof body.uploadId === "string" ? body.uploadId.trim() : "";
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
  if (
    body.imageFit === "blur" ||
    body.imageFit === "indigo" ||
    body.imageFit === "cover"
  ) {
    updates.imageFit = body.imageFit;
  }

  const bannerRef = db.collection("app_banners").doc(id);
  const existingSnap = await bannerRef.get();
  const prevImagePath = String(existingSnap.data()?.imagePath ?? "");

  await bannerRef.update(updates);

  if (uploadId && /^[a-zA-Z0-9_-]{8,64}$/.test(uploadId)) {
    await db
      .collection("media_uploads")
      .doc(uploadId)
      .update({
        status: "attached",
        linkedDocPath: `app_banners/${id}`,
        updatedAt: FieldValue.serverTimestamp(),
      })
      .catch(() => undefined);
  }

  // Delete replaced R2 banner image if imageUrl/imagePath changed
  if (
    prevImagePath &&
    prevImagePath.startsWith("r2:public:banners/") &&
    ((typeof updates.imagePath === "string" && updates.imagePath !== prevImagePath) ||
      (typeof updates.imageUrl === "string" && updates.imageUrl === ""))
  ) {
    await deleteR2ByStorageRef(prevImagePath);
  }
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

  const bannerRef = db.collection("app_banners").doc(id);
  const existingSnap = await bannerRef.get();
  const prevImagePath = String(existingSnap.data()?.imagePath ?? "");

  await bannerRef.delete();

  if (prevImagePath && prevImagePath.startsWith("r2:public:banners/")) {
    await deleteR2ByStorageRef(prevImagePath);
  }
  await logAdminAction({
    admin,
    action: "delete",
    resource: "banner",
    resourceId: id,
    summary: `حذف البنر (${id})`,
  });
  return NextResponse.json({ ok: true });
}
