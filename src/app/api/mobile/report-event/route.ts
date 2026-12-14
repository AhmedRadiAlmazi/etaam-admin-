import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import {
  getAdminAuth,
  getAdminFirestore,
  verifyAppCheckHeader,
} from "@/lib/firebase/admin";
import { checkRateLimit } from "@/lib/services/rate-limit.service";
import {
  extractHashedIp,
  logSecurityEvent,
} from "@/lib/services/security-monitor.service";

/**
 * Spark-friendly replacement for the `onReportCreated` Cloud Function.
 * Idempotently increments `food_items.reportCount` for the caller's report
 * (`reports/{foodItemId}_{uid}`) and auto-transitions status to `reported`
 * once `autoReportThreshold` is reached.
 */
export async function POST(request: Request) {
  const authHeader = request.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return NextResponse.json(
      { error: "مطلوب رمز مصادقة Firebase صالح." },
      { status: 401 }
    );
  }

  const adminAuth = getAdminAuth();
  const db = getAdminFirestore();
  if (!adminAuth || !db) {
    return NextResponse.json(
      { error: "Firebase Admin غير مهيأ على الخادم." },
      { status: 503 }
    );
  }

  const hashedIp = extractHashedIp(request);
  const appCheck = await verifyAppCheckHeader(
    request.headers.get("x-firebase-appcheck")
  );
  if (!appCheck.valid) {
    await logSecurityEvent(db, {
      eventType: "app_check_failed",
      severity: appCheck.enforced ? "high" : "low",
      operation: "mobile_report_event",
      reason: appCheck.reason ?? "invalid_app_check_token",
      metadata: { enforced: appCheck.enforced, ipHash: hashedIp },
    });
    if (!appCheck.allowed) {
      return NextResponse.json(
        { error: "فشل التحقق من أصالة التطبيق (App Check)." },
        { status: 403 }
      );
    }
  }

  let decoded;
  try {
    decoded = await adminAuth.verifyIdToken(authHeader.slice(7).trim());
  } catch {
    return NextResponse.json(
      { error: "رمز المصادقة غير صالح أو منتهي الصلاحية." },
      { status: 401 }
    );
  }

  const isAnonymous = decoded.firebase?.sign_in_provider === "anonymous";
  const rate = await checkRateLimit(db, {
    operation: "submit_report",
    subjectId: decoded.uid,
    secondarySubjectId: hashedIp,
    isAnonymous,
  });
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: "تم تجاوز الحد المسموح لإرسال البلاغات. يرجى المحاولة لاحقاً.",
        retryAfterSeconds: rate.retryAfterSeconds,
      },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    );
  }

  const body = (await request.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  const foodItemId =
    typeof body?.foodItemId === "string" ? body.foodItemId.trim() : "";

  if (!foodItemId || foodItemId.includes("/")) {
    return NextResponse.json({ error: "معرف الوجبة غير صالح." }, { status: 400 });
  }

  const settingsSnap = await db.collection("app_settings").doc("global").get();
  const rawThreshold = settingsSnap.data()?.autoReportThreshold;
  const threshold =
    typeof rawThreshold === "number" &&
    Number.isFinite(rawThreshold) &&
    rawThreshold > 0
      ? rawThreshold
      : 2;

  const reportRef = db
    .collection("reports")
    .doc(`${foodItemId}_${decoded.uid}`);
  const foodRef = db.collection("food_items").doc(foodItemId);

  let processed = false;
  let transitionedToReported = false;

  await db.runTransaction(async (tx) => {
    const [reportSnap, foodSnap] = await Promise.all([
      tx.get(reportRef),
      tx.get(foodRef),
    ]);

    if (!reportSnap.exists || reportSnap.data()?.processedAt) {
      return;
    }

    const now = FieldValue.serverTimestamp();
    if (!foodSnap.exists) {
      tx.update(reportRef, { processedAt: now });
      processed = true;
      return;
    }

    const data = foodSnap.data() ?? {};
    const nextCount = ((data.reportCount as number | undefined) ?? 0) + 1;
    const updates: Record<string, unknown> = {
      reportCount: nextCount,
      updatedAt: now,
    };

    let binRef: FirebaseFirestore.DocumentReference | null = null;
    let currentBinCount = 0;

    if (data.status === "available" && nextCount >= threshold) {
      updates.status = "reported";
      if (data.binCountSynced !== "reported") {
        updates.binCountSynced = "reported";
        const binId = typeof data.binId === "string" ? data.binId.trim() : "";
        if (binId && !binId.includes("/")) {
          binRef = db.collection("bins").doc(binId);
          const binSnap = await tx.get(binRef);
          if (binSnap.exists) {
            currentBinCount = Number(binSnap.data()?.availableFoodCount ?? 0);
          } else {
            binRef = null;
          }
        }
      }
      transitionedToReported = true;
    }

    tx.update(reportRef, { processedAt: now });
    tx.update(foodRef, updates);
    if (binRef) {
      tx.update(binRef, {
        availableFoodCount: Math.max(0, currentBinCount - 1),
        updatedAt: now,
      });
    }
    processed = true;
  });

  return NextResponse.json({
    ok: true,
    processed,
    transitionedToReported,
  });
}
