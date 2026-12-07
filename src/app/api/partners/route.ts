import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminFirestore, verifyAdminRequest } from "@/lib/firebase/admin";
import { logAdminAction } from "@/lib/services/audit-log.service";
import type { PartnerType } from "@/types";

const ALLOWED_TYPES: PartnerType[] = [
  "restaurant",
  "bakery",
  "home_kitchen",
  "supermarket",
  "charity",
];

export async function POST(request: Request) {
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

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const type: PartnerType = ALLOWED_TYPES.includes(body.type as PartnerType)
    ? (body.type as PartnerType)
    : "restaurant";
  const city = typeof body.city === "string" ? body.city.trim() : "";
  const neighborhood =
    typeof body.neighborhood === "string" ? body.neighborhood.trim() : "";
  const dailyScheduleAr =
    typeof body.dailyScheduleAr === "string" ? body.dailyScheduleAr.trim() : "";
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";
  const notes = typeof body.notes === "string" ? body.notes.trim() : "";
  const binId =
    typeof body.binId === "string" && body.binId.trim() && !body.binId.includes("/")
      ? body.binId.trim()
      : null;

  if (name.length < 2) {
    return NextResponse.json(
      { error: "اسم الشريك مطلوب (حرفان على الأقل)" },
      { status: 400 }
    );
  }

  let binName = "";
  if (binId) {
    const binSnap = await db.collection("bins").doc(binId).get();
    if (binSnap.exists) {
      binName = String(binSnap.data()?.name ?? "");
    }
  }

  const docRef = await db.collection("partners").add({
    name,
    type,
    city,
    neighborhood,
    binId,
    binName,
    dailyScheduleAr,
    phone,
    notes,
    isVerified: body.isVerified !== false,
    isActive: true,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
    createdBy: admin.uid,
  });

  await logAdminAction({
    admin,
    action: "create",
    resource: "partner",
    resourceId: docRef.id,
    summary: `إضافة شريك موثّق: ${name}${dailyScheduleAr ? ` (${dailyScheduleAr})` : ""}`,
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

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) {
    return NextResponse.json({ error: "صيغة الطلب غير صالحة" }, { status: 400 });
  }

  const id = typeof body.id === "string" ? body.id.trim() : "";
  if (!id || id.includes("/")) {
    return NextResponse.json({ error: "معرف الشريك غير صالح" }, { status: 400 });
  }

  const updates: Record<string, unknown> = {
    updatedAt: FieldValue.serverTimestamp(),
  };

  if (typeof body.name === "string" && body.name.trim().length >= 2) {
    updates.name = body.name.trim();
  }
  if (ALLOWED_TYPES.includes(body.type as PartnerType)) {
    updates.type = body.type;
  }
  if (typeof body.city === "string") updates.city = body.city.trim();
  if (typeof body.neighborhood === "string") {
    updates.neighborhood = body.neighborhood.trim();
  }
  if (typeof body.dailyScheduleAr === "string") {
    updates.dailyScheduleAr = body.dailyScheduleAr.trim();
  }
  if (typeof body.phone === "string") updates.phone = body.phone.trim();
  if (typeof body.notes === "string") updates.notes = body.notes.trim();
  if (typeof body.isVerified === "boolean") updates.isVerified = body.isVerified;
  if (typeof body.isActive === "boolean") updates.isActive = body.isActive;

  if (body.binId !== undefined) {
    const binId =
      typeof body.binId === "string" && body.binId.trim() && !body.binId.includes("/")
        ? body.binId.trim()
        : null;
    updates.binId = binId;
    if (binId) {
      const binSnap = await db.collection("bins").doc(binId).get();
      updates.binName = binSnap.exists ? String(binSnap.data()?.name ?? "") : "";
    } else {
      updates.binName = "";
    }
  }

  await db.collection("partners").doc(id).update(updates);

  await logAdminAction({
    admin,
    action: "update",
    resource: "partner",
    resourceId: id,
    summary: `تحديث بيانات الشريك (${typeof updates.name === "string" ? updates.name : id})`,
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
    return NextResponse.json({ error: "معرف الشريك غير صالح" }, { status: 400 });
  }

  await db.collection("partners").doc(id).delete();

  await logAdminAction({
    admin,
    action: "delete",
    resource: "partner",
    resourceId: id,
    summary: `حذف الشريك (${id})`,
  });

  return NextResponse.json({ ok: true });
}
