import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  getAdminFirestore,
  verifyAdminRequest,
  verifyAdminSessionCookie,
} from "@/lib/firebase/admin";
import type { FoodItemRecord, FoodItemStatus } from "@/types";

export async function GET(request: Request) {
  let session = await verifyAdminRequest(request.headers.get("authorization"));
  if (!session) {
    const cookieStore = await cookies();
    session = await verifyAdminSessionCookie(
      cookieStore.get(ADMIN_SESSION_COOKIE)?.value
    );
  }
  if (!session) {
    return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  }

  const db = getAdminFirestore();
  if (!db) {
    return NextResponse.json({ items: [] });
  }

  const { searchParams } = new URL(request.url);
  const uid = (searchParams.get("uid") || "").trim();
  const deviceId = (searchParams.get("deviceId") || "").trim();

  if (!uid && !deviceId) {
    return NextResponse.json({ items: [] });
  }

  const queries = [];
  if (uid) {
    queries.push(
      db.collection("food_items").where("donorUid", "==", uid).limit(50).get()
    );
  }
  if (deviceId) {
    queries.push(
      db
        .collection("food_items")
        .where("donorDeviceId", "==", deviceId)
        .limit(50)
        .get()
    );
  }

  const snapshots = await Promise.all(queries);
  const merged = new Map<string, FoodItemRecord>();

  for (const snap of snapshots) {
    for (const doc of snap.docs) {
      const d = doc.data();
      merged.set(doc.id, {
        id: doc.id,
        title: String(d.title ?? ""),
        description: String(d.description ?? ""),
        imageUrl: String(d.imageUrl ?? ""),
        categoryId: String(d.categoryId ?? ""),
        categoryNameAr: String(d.categoryNameAr ?? ""),
        requiresCooling: Boolean(d.requiresCooling),
        binId: String(d.binId ?? ""),
        binName: String(d.binName ?? ""),
        status: (d.status as FoodItemStatus) || "available",
        preparedAt: d.preparedAt?.toDate?.()?.toISOString() ?? "",
        publishedAt: d.publishedAt?.toDate?.()?.toISOString() ?? "",
        expiresAt: d.expiresAt?.toDate?.()?.toISOString() ?? "",
        reportCount: Number(d.reportCount ?? 0),
        donorUid: String(d.donorUid ?? ""),
        donorDeviceId: String(d.donorDeviceId ?? ""),
        donorDisplayName: String(d.donorDisplayName ?? ""),
        donorHasAccount: Boolean(d.donorHasAccount),
        ratingCount: Number(d.ratingCount ?? 0),
        averageRating: Number(d.averageRating ?? 0),
      });
    }
  }

  const items = Array.from(merged.values()).sort((a, b) =>
    b.publishedAt.localeCompare(a.publishedAt)
  );

  return NextResponse.json({ items });
}
