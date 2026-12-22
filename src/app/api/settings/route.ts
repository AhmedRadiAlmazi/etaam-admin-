import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminFirestore, verifyAdminRequest } from "@/lib/firebase/admin";
import { ADMIN_CACHE_TAGS } from "@/lib/services/admin-data.service";
import { logAdminAction } from "@/lib/services/audit-log.service";
import {
  DEFAULT_FEATURE_ACCESS,
  DEFAULT_SUPPORT_SETTINGS,
  type FeatureAccessMap,
  type FeatureKey,
  type SupportSettings,
} from "@/types";

export async function PUT(request: Request) {
  const admin = await verifyAdminRequest(request.headers.get("authorization"));
  if (!admin) {
    return NextResponse.json({ error: "غير مصرح لك بهذه العملية" }, { status: 401 });
  }
  if (admin.role !== "super_admin") {
    return NextResponse.json(
      { error: "تعديل الإعدادات العامة متاح للمدير العام فقط." },
      { status: 403 }
    );
  }
  const db = getAdminFirestore();
  if (!db) {
    return NextResponse.json({ error: "Firebase Admin SDK غير مهيأ" }, { status: 503 });
  }

  const body = (await request.json()) as Record<string, unknown>;
  const searchRadiusKm = Number(body.searchRadiusKm);
  const maxPendingDepositMinutes = Number(body.maxPendingDepositMinutes);
  const autoReportThreshold = Number(body.autoReportThreshold);
  const hasPostClaimWindow = body.postClaimReportWindowMinutes !== undefined;
  const postClaimReportWindowMinutes = hasPostClaimWindow
    ? Number(body.postClaimReportWindowMinutes)
    : 4320;

  if (
    !Number.isFinite(searchRadiusKm) ||
    searchRadiusKm < 1 ||
    searchRadiusKm > 50 ||
    !Number.isFinite(maxPendingDepositMinutes) ||
    maxPendingDepositMinutes < 10 ||
    !Number.isFinite(autoReportThreshold) ||
    autoReportThreshold < 1 ||
    !Number.isFinite(postClaimReportWindowMinutes) ||
    postClaimReportWindowMinutes < 1 ||
    postClaimReportWindowMinutes > 10080
  ) {
    return NextResponse.json(
      { error: "قيم الإعدادات خارج النطاق المسموح (نافذة الإبلاغ بعد الاستلام: 1 إلى 10080 دقيقة)." },
      { status: 400 }
    );
  }

  const rawAccess =
    (body.featureAccess as Record<string, unknown> | undefined) ?? {};
  const featureAccess: FeatureAccessMap = { ...DEFAULT_FEATURE_ACCESS };
  (Object.keys(DEFAULT_FEATURE_ACCESS) as FeatureKey[]).forEach((key) => {
    featureAccess[key] = Boolean(rawAccess[key]);
  });

  const lockedKeys = (Object.keys(featureAccess) as FeatureKey[]).filter(
    (key) => featureAccess[key]
  );
  const enableUserAccounts =
    Boolean(body.enableUserAccounts) || lockedKeys.length > 0;

  const rawSupport =
    (body.supportSettings as Record<string, unknown> | undefined) ?? undefined;
  let supportSettings: SupportSettings | undefined;
  if (rawSupport && typeof rawSupport === "object") {
    const parsedLimit = Number(rawSupport.guestMessageLimit);
    const guestMessageLimit =
      Number.isFinite(parsedLimit) && parsedLimit >= 0 && parsedLimit <= 100
        ? Math.round(parsedLimit)
        : DEFAULT_SUPPORT_SETTINGS.guestMessageLimit;

    supportSettings = {
      enabled:
        typeof rawSupport.enabled === "boolean"
          ? rawSupport.enabled
          : DEFAULT_SUPPORT_SETTINGS.enabled,
      disabledMessageAr:
        typeof rawSupport.disabledMessageAr === "string" &&
        rawSupport.disabledMessageAr.trim()
          ? rawSupport.disabledMessageAr.trim().slice(0, 300)
          : DEFAULT_SUPPORT_SETTINGS.disabledMessageAr,
      allowGuestMessages:
        typeof rawSupport.allowGuestMessages === "boolean"
          ? rawSupport.allowGuestMessages
          : DEFAULT_SUPPORT_SETTINGS.allowGuestMessages,
      guestMessageLimit,
      welcomeMessageAr:
        typeof rawSupport.welcomeMessageAr === "string" &&
        rawSupport.welcomeMessageAr.trim()
          ? rawSupport.welcomeMessageAr.trim().slice(0, 300)
          : DEFAULT_SUPPORT_SETTINGS.welcomeMessageAr,
    };
  }

  await db
    .collection("app_settings")
    .doc("global")
    .set(
      {
        searchRadiusKm,
        maxPendingDepositMinutes: Math.round(maxPendingDepositMinutes),
        autoReportThreshold: Math.round(autoReportThreshold),
        postClaimReportWindowMinutes: Math.round(postClaimReportWindowMinutes),
        enableUserAccounts,
        maintenanceMode: Boolean(body.maintenanceMode),
        safetyNoticeAr:
          typeof body.safetyNoticeAr === "string"
            ? body.safetyNoticeAr.trim()
            : "",
        featureAccess,
        ...(supportSettings ? { supportSettings } : {}),
        updatedAt: FieldValue.serverTimestamp(),
        updatedBy: admin.uid,
      },
      { merge: true }
    );

  await logAdminAction({
    admin,
    action: "update",
    resource: "settings",
    resourceId: "global",
    summary: `تحديث إعدادات التطبيق (الصيانة: ${Boolean(body.maintenanceMode) ? "مفعّل" : "متوقف"}، الحسابات: ${enableUserAccounts ? "متاحة" : "مخفية"}، الميزات المقفلة: ${lockedKeys.length > 0 ? lockedKeys.join(", ") : "لا يوجد"})`,
  });

  revalidateTag(ADMIN_CACHE_TAGS.settings);
  return NextResponse.json({ ok: true });
}
