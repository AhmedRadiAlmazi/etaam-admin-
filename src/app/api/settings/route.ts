import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminFirestore, verifyAdminRequest } from "@/lib/firebase/admin";
import {
  DEFAULT_FEATURE_ACCESS,
  type FeatureAccessMap,
  type FeatureKey,
} from "@/types";

export async function PUT(request: Request) {
  const admin = await verifyAdminRequest(request.headers.get("authorization"));
  if (!admin) {
    return NextResponse.json({ error: "غير مصرح لك بهذه العملية" }, { status: 401 });
  }
  const db = getAdminFirestore();
  if (!db) {
    return NextResponse.json({ error: "Firebase Admin SDK غير مهيأ" }, { status: 503 });
  }

  const body = (await request.json()) as Record<string, unknown>;
  const searchRadiusKm = Number(body.searchRadiusKm);
  const maxPendingDepositMinutes = Number(body.maxPendingDepositMinutes);
  const autoReportThreshold = Number(body.autoReportThreshold);

  if (
    !Number.isFinite(searchRadiusKm) ||
    searchRadiusKm < 1 ||
    searchRadiusKm > 50 ||
    !Number.isFinite(maxPendingDepositMinutes) ||
    maxPendingDepositMinutes < 10 ||
    !Number.isFinite(autoReportThreshold) ||
    autoReportThreshold < 1
  ) {
    return NextResponse.json(
      { error: "قيم الإعدادات خارج النطاق المسموح" },
      { status: 400 }
    );
  }

  const rawAccess =
    (body.featureAccess as Record<string, unknown> | undefined) ?? {};
  const featureAccess: FeatureAccessMap = { ...DEFAULT_FEATURE_ACCESS };
  (Object.keys(DEFAULT_FEATURE_ACCESS) as FeatureKey[]).forEach((key) => {
    featureAccess[key] = Boolean(rawAccess[key]);
  });

  await db
    .collection("app_settings")
    .doc("global")
    .set(
      {
        searchRadiusKm,
        maxPendingDepositMinutes: Math.round(maxPendingDepositMinutes),
        autoReportThreshold: Math.round(autoReportThreshold),
        enableUserAccounts: Boolean(body.enableUserAccounts),
        maintenanceMode: Boolean(body.maintenanceMode),
        safetyNoticeAr:
          typeof body.safetyNoticeAr === "string"
            ? body.safetyNoticeAr.trim()
            : "",
        featureAccess,
        updatedAt: FieldValue.serverTimestamp(),
        updatedBy: admin.uid,
      },
      { merge: true }
    );

  return NextResponse.json({ ok: true });
}
