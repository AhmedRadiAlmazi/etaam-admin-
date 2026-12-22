import { NextResponse } from "next/server";
import {
  getAdminAuth,
  getAdminFirestore,
  verifyAppCheckHeader,
} from "@/lib/firebase/admin";
import {
  checkRateLimit,
  type RateLimitedOperation,
} from "@/lib/services/rate-limit.service";
import {
  extractHashedIp,
  logSecurityEvent,
} from "@/lib/services/security-monitor.service";
import { validateImageUpload } from "@/lib/utils/upload-validator";
import { verifyUserAndDeviceStanding } from "@/lib/services/media-auth.service";

const ALLOWED_OPERATIONS: RateLimitedOperation[] = [
  "create_food",
  "upload_image",
  "submit_report",
  "search_requests",
  "update_listing",
];

/**
 * Unified server-side abuse guard for mobile operations.
 * Verifies:
 * 1. Firebase App Check token (`APP_CHECK_ENFORCEMENT=monitor|enforce`).
 * 2. Firebase Auth ID token (supports both registered and anonymous UIDs).
 * 3. Account/device ban status.
 * 4. Transactional server-side rate limits (stricter for anonymous users).
 * 5. Optional image upload header/size/type validation for `upload_image`.
 */
export async function POST(request: Request) {
  const adminAuth = getAdminAuth();
  const db = getAdminFirestore();
  if (!adminAuth || !db) {
    return NextResponse.json(
      { error: "Firebase Admin غير مهيأ على الخادم." },
      { status: 503 }
    );
  }

  const hashedIp = extractHashedIp(request);

  // 1. Verify Firebase App Check header
  const appCheck = await verifyAppCheckHeader(
    request.headers.get("x-firebase-appcheck")
  );
  if (!appCheck.valid) {
    await logSecurityEvent(db, {
      eventType: "app_check_failed",
      severity: appCheck.enforced ? "high" : "low",
      operation: "mobile_guard",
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

  // 2. Verify Firebase Auth ID token
  const authHeader = request.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    await logSecurityEvent(db, {
      eventType: "unauthorized_access",
      severity: "medium",
      operation: "mobile_guard",
      reason: "missing_bearer_token",
      metadata: { ipHash: hashedIp },
    });
    return NextResponse.json(
      { error: "مطلوب رمز مصادقة Firebase صالح." },
      { status: 401 }
    );
  }

  let decoded;
  try {
    decoded = await adminAuth.verifyIdToken(authHeader.slice(7).trim(), true);
  } catch {
    await logSecurityEvent(db, {
      eventType: "unauthorized_access",
      severity: "medium",
      operation: "mobile_guard",
      reason: "invalid_id_token",
      metadata: { ipHash: hashedIp },
    });
    return NextResponse.json(
      { error: "رمز المصادقة غير صالح أو منتهي الصلاحية." },
      { status: 401 }
    );
  }

  const body = (await request.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  const operation = body?.operation as RateLimitedOperation | undefined;
  if (!operation || !ALLOWED_OPERATIONS.includes(operation)) {
    return NextResponse.json({ error: "نوع العملية غير صالح." }, { status: 400 });
  }

  const isAnonymous = decoded.firebase?.sign_in_provider === "anonymous";
  const deviceId =
    typeof body?.deviceId === "string" ? body.deviceId.trim() : null;

  // 2.5 Verify account & device ban standing
  const standing = await verifyUserAndDeviceStanding(db, {
    uid: decoded.uid,
    deviceId,
  });
  if (!standing.allowed) {
    await logSecurityEvent(db, {
      eventType: "unauthorized_access",
      severity: "high",
      uid: decoded.uid,
      isAnonymous,
      operation,
      reason: standing.reason ?? "banned",
      metadata: { ipHash: hashedIp },
    });
    return NextResponse.json(
      { error: standing.errorAr ?? "الحساب أو الجهاز محظور." },
      { status: standing.statusCode ?? 403 }
    );
  }

  // 3. Enforce upload header/size/magic-byte rules when operation === "upload_image"
  if (operation === "upload_image") {
    const fileSizeBytes = Number(body?.fileSizeBytes ?? 0);
    const declaredContentType =
      typeof body?.contentType === "string" ? body.contentType : null;
    const fileName = typeof body?.fileName === "string" ? body.fileName : null;
    const existingImageCount =
      typeof body?.existingImageCount === "number" ? body.existingImageCount : 0;
    const headerB64 =
      typeof body?.magicBytesBase64 === "string" ? body.magicBytesBase64 : "";

    const headerBytes = headerB64
      ? Uint8Array.from(Buffer.from(headerB64, "base64"))
      : new Uint8Array(0);

    // Validate header + declared size
    const uploadCheck = validateImageUpload({
      bytes: headerBytes,
      declaredContentType,
      fileName,
      existingImageCount,
    });

    const overSize = !Number.isFinite(fileSizeBytes) || fileSizeBytes <= 0 || fileSizeBytes > 5 * 1024 * 1024;
    if (!uploadCheck.valid || overSize) {
      const reason = overSize
        ? "حجم الصورة يتجاوز الحد الأقصى المسموح به (5 ميجابايت)."
        : (uploadCheck.reason ?? "ملف غير صالح.");
      await logSecurityEvent(db, {
        eventType: "upload_rejected",
        severity: "medium",
        uid: decoded.uid,
        isAnonymous,
        operation: "upload_image",
        reason,
        metadata: {
          fileSizeBytes: Number.isFinite(fileSizeBytes) ? fileSizeBytes : -1,
          ipHash: hashedIp,
        },
      });
      return NextResponse.json({ error: reason }, { status: 400 });
    }
  }

  // 4. Enforce transactional rate limit (stricter for anonymous users)
  const decision = await checkRateLimit(db, {
    operation,
    subjectId: decoded.uid,
    secondarySubjectId: hashedIp,
    isAnonymous,
  });

  if (!decision.allowed) {
    return NextResponse.json(
      {
        error: decision.blocked
          ? "تم إيقاف هذه العملية مؤقتاً بسبب تجاوز الحد المسموح بشكل متكرر."
          : "تم تجاوز الحد المسموح للطلبات. يرجى المحاولة لاحقاً.",
        retryAfterSeconds: decision.retryAfterSeconds,
        limit: decision.limit,
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(decision.retryAfterSeconds),
        },
      }
    );
  }

  return NextResponse.json({
    ok: true,
    operation,
    remaining: decision.remaining,
    limit: decision.limit,
    appCheckValid: appCheck.valid,
  });
}
