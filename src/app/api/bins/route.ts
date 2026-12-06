import { NextResponse } from "next/server";
import { FieldValue, GeoPoint } from "firebase-admin/firestore";
import { getAdminFirestore, verifyAdminRequest } from "@/lib/firebase/admin";
import { encodeGeohash, isValidCoordinates } from "@/lib/utils/geohash";

export async function POST(request: Request) {
  const admin = await verifyAdminRequest(request.headers.get("authorization"));
  if (!admin) {
    return NextResponse.json({ error: "غير مصرح لك بهذه العملية" }, { status: 401 });
  }

  const db = getAdminFirestore();
  if (!db) {
    return NextResponse.json(
      { error: "Firebase Admin SDK غير مهيأ" },
      { status: 503 }
    );
  }

  const body = (await request.json()) as Record<string, unknown>;
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const lat = Number(body.latitude);
  const lng = Number(body.longitude);

  if (name.length < 2 || !isValidCoordinates(lat, lng)) {
    return NextResponse.json(
      { error: "اسم الحاوية أو الإحداثيات الجغرافية غير صالحة" },
      { status: 400 }
    );
  }

  const docRef = await db.collection("bins").add({
    name,
    description: typeof body.description === "string" ? body.description.trim() : "",
    address: typeof body.address === "string" ? body.address.trim() : "",
    neighborhood:
      typeof body.neighborhood === "string" ? body.neighborhood.trim() : "",
    city: typeof body.city === "string" ? body.city.trim() : "",
    location: new GeoPoint(lat, lng),
    geohash: encodeGeohash(lat, lng, 9),
    hasCooling: Boolean(body.hasCooling),
    status: "active",
    availableFoodCount: 0,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
    createdBy: admin.uid,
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
  if (!id) {
    return NextResponse.json({ error: "معرف الحاوية مطلوب" }, { status: 400 });
  }

  const updates: Record<string, unknown> = {
    updatedAt: FieldValue.serverTimestamp(),
  };

  if (typeof body.name === "string" && body.name.trim().length >= 2) {
    updates.name = body.name.trim();
  }
  if (typeof body.description === "string") {
    updates.description = body.description.trim();
  }
  if (typeof body.address === "string") {
    updates.address = body.address.trim();
  }
  if (typeof body.neighborhood === "string") {
    updates.neighborhood = body.neighborhood.trim();
  }
  if (typeof body.city === "string") {
    updates.city = body.city.trim();
  }
  if (typeof body.hasCooling === "boolean") {
    updates.hasCooling = body.hasCooling;
  }
  if (
    typeof body.status === "string" &&
    ["active", "maintenance", "inactive"].includes(body.status)
  ) {
    updates.status = body.status;
  }
  if (body.latitude !== undefined && body.longitude !== undefined) {
    const lat = Number(body.latitude);
    const lng = Number(body.longitude);
    if (!isValidCoordinates(lat, lng)) {
      return NextResponse.json({ error: "الإحداثيات غير صالحة" }, { status: 400 });
    }
    updates.location = new GeoPoint(lat, lng);
    updates.geohash = encodeGeohash(lat, lng, 9);
  }

  await db.collection("bins").doc(id).update(updates);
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
    return NextResponse.json({ error: "معرف الحاوية مطلوب" }, { status: 400 });
  }

  await db.collection("bins").doc(id).delete();
  return NextResponse.json({ ok: true });
}
