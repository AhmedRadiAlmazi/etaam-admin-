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

const EVENT_FIELD_MAP: Record<string, string> = {
  impression: "impressionsCount",
  click: "clicksCount",
  whatsapp: "whatsappClicks",
  phone: "phoneClicks",
  map: "mapClicks",
  link: "linkClicks",
};

/**
 * Records ad/banner engagement counters atomically via Admin SDK
 * (`app_banners` Firestore rules forbid direct client writes).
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
      operation: "mobile_banner_event",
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
    operation: "banner_event",
    subjectId: decoded.uid,
    secondarySubjectId: hashedIp,
    isAnonymous,
  });
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: "تم تجاوز الحد المسموح لتسجيل أحداث البنر.",
        retryAfterSeconds: rate.retryAfterSeconds,
      },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    );
  }

  const body = (await request.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  const bannerId =
    typeof body?.bannerId === "string" ? body.bannerId.trim() : "";
  const event = typeof body?.event === "string" ? body.event.trim() : "";
  const counterField = EVENT_FIELD_MAP[event];

  if (!bannerId || bannerId.includes("/") || bannerId.length > 120) {
    return NextResponse.json({ error: "معرف البنر غير صالح." }, { status: 400 });
  }
  if (!counterField) {
    return NextResponse.json({ error: "نوع الحدث غير صالح." }, { status: 400 });
  }

  const bannerRef = db.collection("app_banners").doc(bannerId);
  const snap = await bannerRef.get();
  if (!snap.exists) {
    return NextResponse.json({ error: "البنر غير موجود." }, { status: 404 });
  }

  const endAtRaw = typeof snap.data()?.endAt === "string" ? snap.data()!.endAt.trim() : "";
  const todayIso = new Date().toISOString().slice(0, 10);
  const isPostContract = /^\d{4}-\d{2}-\d{2}$/.test(endAtRaw) && todayIso > endAtRaw;

  const updates: Record<string, unknown> = {
    [counterField]: FieldValue.increment(1),
    lastEventAt: FieldValue.serverTimestamp(),
  };
  if (isPostContract && event === "impression") {
    updates.postContractImpressions = FieldValue.increment(1);
  } else if (isPostContract && event === "click") {
    updates.postContractClicks = FieldValue.increment(1);
  }

  await bannerRef.update(updates);

  return NextResponse.json({ ok: true });
}
