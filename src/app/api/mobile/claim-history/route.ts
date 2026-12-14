import { NextResponse } from "next/server";
import {
  getAdminAuth,
  getAdminFirestore,
  verifyAppCheckHeader,
} from "@/lib/firebase/admin";
import { executeSecureOwnershipTransfer } from "@/lib/services/ownership-transfer.service";
import { checkRateLimit } from "@/lib/services/rate-limit.service";
import {
  extractHashedIp,
  logSecurityEvent,
} from "@/lib/services/security-monitor.service";

/**
 * Cryptographically verified ownership transfer endpoint.
 *
 * - Authenticated account UID is ALWAYS extracted from `Authorization: Bearer <idToken>`.
 * - When transferring listings from a previous anonymous session (e.g. `signInWithEmail`),
 *   the client must provide `anonymousIdToken`, which is cryptographically verified via
 *   `adminAuth.verifyIdToken(anonymousIdToken)` (never trusting raw `previousAnonymousUid`
 *   or unverified `deviceId` strings).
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
      { status: 500 }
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
      operation: "claim_history",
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

  const provider = decoded.firebase?.sign_in_provider;
  if (provider === "anonymous") {
    return NextResponse.json(
      { error: "يجب تسجيل الدخول بحساب مسجّل لتوثيق المساهمات." },
      { status: 403 }
    );
  }

  const rate = await checkRateLimit(db, {
    operation: "claim_history",
    subjectId: decoded.uid,
    secondarySubjectId: hashedIp,
    isAnonymous: false,
  });
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: "تم تجاوز الحد المسموح لتوثيق المساهمات. يرجى المحاولة لاحقاً.",
        retryAfterSeconds: rate.retryAfterSeconds,
      },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    body = {};
  }

  const deviceId =
    typeof body.deviceId === "string" ? body.deviceId.trim().slice(0, 128) : "";
  const requestedName =
    typeof body.displayName === "string"
      ? body.displayName.trim().slice(0, 80)
      : "";
  const anonymousIdToken =
    typeof body.anonymousIdToken === "string" ? body.anonymousIdToken.trim() : "";

  // Cryptographically verify optional anonymousIdToken to prove live possession of U_anon
  let verifiedAnonymousUid: string | null = null;
  if (anonymousIdToken) {
    try {
      const anonDecoded = await adminAuth.verifyIdToken(anonymousIdToken);
      if (anonDecoded.firebase?.sign_in_provider === "anonymous") {
        verifiedAnonymousUid = anonDecoded.uid;
      } else {
        await logSecurityEvent(db, {
          eventType: "unauthorized_access",
          severity: "high",
          uid: decoded.uid,
          isAnonymous: false,
          operation: "ownership_transfer",
          reason: "non_anonymous_token_supplied_as_anonymous_proof",
          metadata: { ipHash: hashedIp },
        });
        return NextResponse.json(
          { error: "رمز إثبات الجلسة المجهولة غير صالح." },
          { status: 403 }
        );
      }
    } catch {
      await logSecurityEvent(db, {
        eventType: "unauthorized_access",
        severity: "high",
        uid: decoded.uid,
        isAnonymous: false,
        operation: "ownership_transfer",
        reason: "invalid_anonymous_proof_token",
        metadata: { ipHash: hashedIp },
      });
      return NextResponse.json(
        { error: "رمز إثبات الجلسة المجهولة غير صالح أو منتهي الصلاحية." },
        { status: 403 }
      );
    }
  }

  const verifiedEmail =
    typeof decoded.email === "string" ? decoded.email.trim() : "";
  const resolvedDisplayName =
    requestedName ||
    (typeof decoded.name === "string" ? decoded.name.trim() : "") ||
    (verifiedEmail ? verifiedEmail.split("@")[0] : "");

  const result = await executeSecureOwnershipTransfer(db, {
    verifiedUid: decoded.uid,
    verifiedEmail,
    displayName: resolvedDisplayName,
    verifiedAnonymousUid,
    deviceId,
    hashedIp,
  });

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error ?? "تعذر نقل الملكية." },
      { status: result.statusCode }
    );
  }

  return NextResponse.json({
    ok: true,
    uid: result.uid,
    attributedCount: result.attributedCount,
    totalUserMeals: result.totalUserMeals,
    transferStatus: result.transferStatus,
  });
}
