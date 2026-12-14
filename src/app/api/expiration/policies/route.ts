import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminFirestore, verifyAdminRequest } from "@/lib/firebase/admin";
import { ADMIN_CACHE_TAGS } from "@/lib/services/admin-data.service";
import { logAdminAction } from "@/lib/services/audit-log.service";
import {
  DEFAULT_SYSTEM_EXPIRY_MINUTES,
  MAX_EXPIRY_MINUTES,
  MIN_EXPIRY_MINUTES,
  formatDurationAr,
  isValidExpiryMinutes,
} from "@/lib/utils/expiration-policy";

/**
 * Updates either:
 * - A category's expiration policy (`scope: "category"`)
 * - The system-wide fallback expiration duration (`scope: "system"`, super_admin only)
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

  const scope = body.scope === "system" ? "system" : "category";

  if (scope === "system") {
    if (admin.role !== "super_admin") {
      return NextResponse.json(
        { error: "تعديل المدة الافتراضية للنظام متاح للمدير العام فقط." },
        { status: 403 }
      );
    }

    const rawMinutes = Number(body.defaultFoodExpiryMinutes);
    if (!isValidExpiryMinutes(rawMinutes)) {
      return NextResponse.json(
        {
          error: `المدة الافتراضية يجب أن تكون بين ${MIN_EXPIRY_MINUTES} دقيقة و ${MAX_EXPIRY_MINUTES} دقيقة.`,
        },
        { status: 400 }
      );
    }
    const nextMinutes = Math.round(rawMinutes);

    const settingsRef = db.collection("app_settings").doc("global");
    const prevSnap = await settingsRef.get();
    const prevMinutes = Number(
      prevSnap.data()?.defaultFoodExpiryMinutes ?? DEFAULT_SYSTEM_EXPIRY_MINUTES
    );

    await settingsRef.set(
      {
        defaultFoodExpiryMinutes: nextMinutes,
        updatedAt: FieldValue.serverTimestamp(),
        updatedBy: admin.uid,
      },
      { merge: true }
    );

    await logAdminAction({
      admin,
      action: "update",
      resource: "expiration",
      resourceId: "system_default",
      summary: `تعديل المدة الافتراضية لصلاحية الطعام في النظام من ${formatDurationAr(prevMinutes)} إلى ${formatDurationAr(nextMinutes)}`,
      previousValue: { defaultFoodExpiryMinutes: prevMinutes },
      newValue: { defaultFoodExpiryMinutes: nextMinutes },
    });

    revalidateTag(ADMIN_CACHE_TAGS.settings);
    return NextResponse.json({
      ok: true,
      scope: "system",
      defaultFoodExpiryMinutes: nextMinutes,
    });
  }

  // Category expiration policy update
  const categoryId = typeof body.categoryId === "string" ? body.categoryId.trim() : "";
  if (!categoryId || categoryId.includes("/")) {
    return NextResponse.json({ error: "معرف التصنيف غير صالح" }, { status: 400 });
  }

  const catRef = db.collection("food_categories").doc(categoryId);
  const prevSnap = await catRef.get();
  if (!prevSnap.exists) {
    return NextResponse.json({ error: "التصنيف غير موجود" }, { status: 404 });
  }

  const prevData = prevSnap.data() ?? {};
  const categoryName = String(prevData.nameAr ?? categoryId);
  const prevMinutes = Number(prevData.defaultExpiryMinutes ?? DEFAULT_SYSTEM_EXPIRY_MINUTES);
  const prevEnabled = prevData.expiryPolicyEnabled !== false;

  const updates: Record<string, unknown> = {
    updatedAt: FieldValue.serverTimestamp(),
  };

  let nextMinutes = prevMinutes;
  let nextEnabled = prevEnabled;

  if (body.defaultExpiryMinutes !== undefined) {
    const parsed = Number(body.defaultExpiryMinutes);
    if (!isValidExpiryMinutes(parsed)) {
      return NextResponse.json(
        {
          error: `مدة الصلاحية يجب أن تكون بين ${MIN_EXPIRY_MINUTES} دقيقة و ${MAX_EXPIRY_MINUTES} دقيقة.`,
        },
        { status: 400 }
      );
    }
    nextMinutes = Math.round(parsed);
    updates.defaultExpiryMinutes = nextMinutes;
  }

  if (typeof body.expiryPolicyEnabled === "boolean") {
    nextEnabled = body.expiryPolicyEnabled;
    updates.expiryPolicyEnabled = nextEnabled;
  }

  await catRef.update(updates);

  const summaryParts: string[] = [];
  if (nextMinutes !== prevMinutes) {
    summaryParts.push(
      `المدة من ${formatDurationAr(prevMinutes)} إلى ${formatDurationAr(nextMinutes)}`
    );
  }
  if (nextEnabled !== prevEnabled) {
    summaryParts.push(nextEnabled ? "تفعيل سياسة التصنيف" : "تعطيل سياسة التصنيف");
  }

  await logAdminAction({
    admin,
    action: "update",
    resource: "expiration",
    resourceId: categoryId,
    summary: `تحديث سياسة صلاحية تصنيف «${categoryName}»: ${summaryParts.join("، ") || "تحديث"}`,
    previousValue: {
      defaultExpiryMinutes: prevMinutes,
      expiryPolicyEnabled: prevEnabled,
    },
    newValue: {
      defaultExpiryMinutes: nextMinutes,
      expiryPolicyEnabled: nextEnabled,
    },
  });

  revalidateTag(ADMIN_CACHE_TAGS.categories);
  return NextResponse.json({
    ok: true,
    scope: "category",
    categoryId,
    defaultExpiryMinutes: nextMinutes,
    expiryPolicyEnabled: nextEnabled,
  });
}
