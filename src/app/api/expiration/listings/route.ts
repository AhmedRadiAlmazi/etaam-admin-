import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { getAdminFirestore, verifyAdminRequest } from "@/lib/firebase/admin";
import { ADMIN_CACHE_TAGS } from "@/lib/services/admin-data.service";
import { logAdminAction } from "@/lib/services/audit-log.service";
import {
  DEFAULT_SYSTEM_EXPIRY_MINUTES,
  MAX_EXPIRY_MINUTES,
  MIN_EXPIRY_MINUTES,
  formatDurationAr,
  isValidExpiryMinutes,
  resolveExpirationPolicy,
} from "@/lib/utils/expiration-policy";

function toDateOrNow(value: unknown): Date {
  if (value && typeof (value as { toDate?: () => Date }).toDate === "function") {
    return (value as { toDate: () => Date }).toDate();
  }
  if (value instanceof Date) return value;
  if (typeof value === "string") {
    const d = new Date(value);
    if (Number.isFinite(d.getTime())) return d;
  }
  return new Date();
}

/**
 * Sets or clears an individual food listing's custom expiration duration.
 * Recalculates `expiresAt` from the item's actual publication/availability time
 * (`depositedAt ?? publishedAt`) and records full audit details.
 */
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

  const foodItemId = typeof body.foodItemId === "string" ? body.foodItemId.trim() : "";
  if (!foodItemId || foodItemId.includes("/")) {
    return NextResponse.json({ error: "معرف الوجبة غير صالح" }, { status: 400 });
  }

  const clearCustom = body.customExpiryMinutes === null;
  const rawCustom = clearCustom ? null : Number(body.customExpiryMinutes);
  if (!clearCustom && !isValidExpiryMinutes(rawCustom)) {
    return NextResponse.json(
      {
        error: `مدة الصلاحية المخصصة يجب أن تكون بين ${MIN_EXPIRY_MINUTES} دقيقة و ${MAX_EXPIRY_MINUTES} دقيقة.`,
      },
      { status: 400 }
    );
  }

  const foodRef = db.collection("food_items").doc(foodItemId);
  const foodSnap = await foodRef.get();
  if (!foodSnap.exists) {
    return NextResponse.json({ error: "إعلان الطعام غير موجود" }, { status: 404 });
  }

  const data = foodSnap.data() ?? {};
  const title = String(data.title ?? foodItemId);
  const categoryId = typeof data.categoryId === "string" ? data.categoryId : "";
  const prevCustom =
    typeof data.customExpiryMinutes === "number" ? data.customExpiryMinutes : null;
  const prevExpiresAt = toDateOrNow(data.expiresAt).toISOString();
  const prevSource = String(data.expiryPolicySource ?? "category");

  const [catSnap, settingsSnap] = await Promise.all([
    categoryId && !categoryId.includes("/")
      ? db.collection("food_categories").doc(categoryId).get()
      : Promise.resolve(null),
    db.collection("app_settings").doc("global").get(),
  ]);

  const catData = catSnap?.exists ? catSnap.data() : undefined;
  const systemDefault = Number(
    settingsSnap.data()?.defaultFoodExpiryMinutes ?? DEFAULT_SYSTEM_EXPIRY_MINUTES
  );

  // Base timestamp is actual availability or publication time
  const baseTime = toDateOrNow(data.depositedAt ?? data.publishedAt ?? data.createdAt);

  const resolved = resolveExpirationPolicy({
    baseTime,
    customExpiryMinutes: clearCustom ? null : Math.round(rawCustom as number),
    categoryDefaultMinutes:
      typeof catData?.defaultExpiryMinutes === "number"
        ? catData.defaultExpiryMinutes
        : null,
    categoryPolicyEnabled: catData ? catData.expiryPolicyEnabled !== false : false,
    systemDefaultMinutes: systemDefault,
  });

  const updates: Record<string, unknown> = {
    customExpiryMinutes: clearCustom ? null : Math.round(rawCustom as number),
    appliedExpiryMinutes: resolved.durationMinutes,
    expiryPolicySource: resolved.source,
    expiresAt: Timestamp.fromDate(resolved.expiresAt),
    updatedAt: FieldValue.serverTimestamp(),
  };

  // If the item was expired and the new expiration is in the future, allow optional reactivation only if requested
  const now = new Date();
  let reactivated = false;
  if (
    body.reactivateIfFuture === true &&
    data.status === "expired" &&
    resolved.expiresAt.getTime() > now.getTime()
  ) {
    const binId = typeof data.binId === "string" ? data.binId.trim() : "";
    await db.runTransaction(async (tx) => {
      const freshFood = await tx.get(foodRef);
      if (!freshFood.exists || freshFood.data()?.status !== "expired") return;

      let binRef: FirebaseFirestore.DocumentReference | null = null;
      let binCount = 0;
      if (binId && !binId.includes("/")) {
        binRef = db.collection("bins").doc(binId);
        const binSnap = await tx.get(binRef);
        if (binSnap.exists) {
          binCount = Number(binSnap.data()?.availableFoodCount ?? 0);
        } else {
          binRef = null;
        }
      }

      tx.update(foodRef, {
        ...updates,
        status: "available",
        expiredAt: null,
        expirationProcessedAt: null,
        binCountSynced: "available",
      });
      if (binRef) {
        tx.update(binRef, {
          availableFoodCount: binCount + 1,
          updatedAt: FieldValue.serverTimestamp(),
        });
      }
      reactivated = true;
    });
  } else {
    await foodRef.update(updates);
  }

  await logAdminAction({
    admin,
    action: "update",
    resource: "expiration",
    resourceId: foodItemId,
    summary: clearCustom
      ? `إلغاء المدة المخصصة للوجبة «${title}» وإعادتها إلى ${formatDurationAr(resolved.durationMinutes)}`
      : `تخصيص مدة صلاحية الوجبة «${title}» إلى ${formatDurationAr(resolved.durationMinutes)}${reactivated ? " (مع إعادة التفعيل)" : ""}`,
    previousValue: {
      customExpiryMinutes: prevCustom,
      expiresAt: prevExpiresAt,
      expiryPolicySource: prevSource,
    },
    newValue: {
      customExpiryMinutes: clearCustom ? null : Math.round(rawCustom as number),
      appliedExpiryMinutes: resolved.durationMinutes,
      expiryPolicySource: resolved.source,
      expiresAt: resolved.expiresAt.toISOString(),
    },
  });

  if (reactivated) {
    revalidateTag(ADMIN_CACHE_TAGS.bins);
  }

  return NextResponse.json({
    ok: true,
    foodItemId,
    customExpiryMinutes: clearCustom ? null : Math.round(rawCustom as number),
    appliedExpiryMinutes: resolved.durationMinutes,
    expiryPolicySource: resolved.source,
    expiresAt: resolved.expiresAt.toISOString(),
    reactivated,
  });
}
