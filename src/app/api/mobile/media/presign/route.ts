import { NextResponse } from "next/server";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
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
import {
  verifyMediaScopePolicy,
  verifyUserAndDeviceStanding,
} from "@/lib/services/media-auth.service";
import {
  ALLOWED_IMAGE_MIME_TYPES,
  validateImageUpload,
  type AllowedImageMimeType,
} from "@/lib/utils/upload-validator";
import {
  buildR2ObjectKey,
  createPresignedPutUrl,
  getBucketForVisibility,
  getR2Config,
} from "@/lib/storage/r2.client";

const MOBILE_SCOPES = ["food_image", "support_attachment"] as const;
type MobileMediaScope = (typeof MOBILE_SCOPES)[number];

const MAX_BYTES_BY_SCOPE: Record<MobileMediaScope, number> = {
  food_image: 1024 * 1024, // 1 MB (compressed client-side before upload)
  support_attachment: 2 * 1024 * 1024, // 2 MB
};

/**
 * Issues a short-lived, cryptographically constrained Cloudflare R2 Presigned PUT URL
 * for mobile clients (`food_image` -> public bucket, `support_attachment` -> private bucket).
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

  const r2Config = getR2Config();
  if (!r2Config) {
    return NextResponse.json(
      { error: "خدمة التخزين Cloudflare R2 غير مهيأة على الخادم." },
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
      operation: "media_presign",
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

  // 2. Verify Firebase Auth ID token (with revocation check)
  const authHeader = request.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    await logSecurityEvent(db, {
      eventType: "unauthorized_access",
      severity: "medium",
      operation: "media_presign",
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
      operation: "media_presign",
      reason: "invalid_or_revoked_id_token",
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
  if (!body) {
    return NextResponse.json({ error: "بيانات الطلب غير صالحة." }, { status: 400 });
  }

  const rawScope = typeof body.scope === "string" ? body.scope.trim() : "";
  if (!MOBILE_SCOPES.includes(rawScope as MobileMediaScope)) {
    return NextResponse.json(
      { error: "نطاق رفع الصورة غير صالح." },
      { status: 400 }
    );
  }
  const scope = rawScope as MobileMediaScope;
  const isAnonymous = decoded.firebase?.sign_in_provider === "anonymous";
  const deviceId =
    typeof body.deviceId === "string" ? body.deviceId.trim() : "";

  // 3. Verify account & device ban standing (+ strict device ownership for support attachments)
  const standing = await verifyUserAndDeviceStanding(db, {
    uid: decoded.uid,
    deviceId: deviceId || null,
    requireDeviceOwnership: scope === "support_attachment",
  });
  if (!standing.allowed) {
    await logSecurityEvent(db, {
      eventType: "unauthorized_access",
      severity: "high",
      uid: decoded.uid,
      isAnonymous,
      operation: "media_presign",
      reason: standing.reason ?? "standing_rejected",
      metadata: { scope, ipHash: hashedIp },
    });
    return NextResponse.json(
      { error: standing.errorAr ?? "غير مصرح بهذه العملية." },
      { status: standing.statusCode ?? 403 }
    );
  }

  // 4. Verify global feature / support policy
  const policy = await verifyMediaScopePolicy(db, {
    scope,
    isAnonymous,
    deviceId: deviceId || null,
  });
  if (!policy.allowed) {
    return NextResponse.json(
      { error: policy.errorAr ?? "هذه الميزة غير متاحة حالياً." },
      { status: policy.statusCode ?? 403 }
    );
  }

  // 5. Validate declared size, MIME, and magic bytes before issuing a presigned URL
  const contentLength = Number(body.contentLength ?? 0);
  const declaredContentType =
    typeof body.contentType === "string"
      ? body.contentType.trim().toLowerCase()
      : "";
  const magicBytesBase64 =
    typeof body.magicBytesBase64 === "string" ? body.magicBytesBase64.trim() : "";
  const sha256Base64 =
    typeof body.sha256Base64 === "string" ? body.sha256Base64.trim() : null;

  const maxBytes = MAX_BYTES_BY_SCOPE[scope];
  if (
    !Number.isInteger(contentLength) ||
    contentLength <= 0 ||
    contentLength > maxBytes
  ) {
    await logSecurityEvent(db, {
      eventType: "upload_rejected",
      severity: "medium",
      uid: decoded.uid,
      isAnonymous,
      operation: "media_presign",
      reason: "invalid_content_length",
      metadata: { scope, contentLength, maxBytes, ipHash: hashedIp },
    });
    return NextResponse.json(
      {
        error: `حجم الصورة غير صالح (الحد الأقصى ${Math.round(
          maxBytes / (1024 * 1024)
        )} ميجابايت بعد الضغط).`,
      },
      { status: 400 }
    );
  }

  if (
    !ALLOWED_IMAGE_MIME_TYPES.includes(
      declaredContentType as AllowedImageMimeType
    )
  ) {
    return NextResponse.json(
      { error: "نوع الصورة غير مدعوم. يُسمح فقط بـ JPEG و PNG و WebP." },
      { status: 400 }
    );
  }

  const headerBytes = magicBytesBase64
    ? Uint8Array.from(Buffer.from(magicBytesBase64, "base64"))
    : new Uint8Array(0);
  const uploadCheck = validateImageUpload({
    bytes: headerBytes,
    declaredContentType,
    maxBytes,
  });
  if (!uploadCheck.valid || !uploadCheck.detectedMime) {
    await logSecurityEvent(db, {
      eventType: "upload_rejected",
      severity: "medium",
      uid: decoded.uid,
      isAnonymous,
      operation: "media_presign",
      reason: uploadCheck.reason ?? "invalid_magic_bytes",
      metadata: { scope, declaredContentType, ipHash: hashedIp },
    });
    return NextResponse.json(
      { error: uploadCheck.reason ?? "محتوى الصورة غير صالح." },
      { status: 400 }
    );
  }

  // 6. Enforce transactional rate limiting (stricter for anonymous users + IP bucket)
  const rateDecision = await checkRateLimit(db, {
    operation: "upload_image",
    subjectId: decoded.uid,
    secondarySubjectId: hashedIp,
    isAnonymous,
  });
  if (!rateDecision.allowed) {
    return NextResponse.json(
      {
        error: rateDecision.blocked
          ? "تم إيقاف رفع الصور مؤقتاً بسبب تجاوز الحد المسموح بشكل متكرر."
          : "تم تجاوز الحد المسموح لرفع الصور. يرجى المحاولة لاحقاً.",
        retryAfterSeconds: rateDecision.retryAfterSeconds,
      },
      {
        status: 429,
        headers: { "Retry-After": String(rateDecision.retryAfterSeconds) },
      }
    );
  }

  // 7. Generate server-owned key & create pending upload ticket
  const ownerId = scope === "support_attachment" ? deviceId : decoded.uid;
  const keyInfo = buildR2ObjectKey({
    scope,
    ownerId,
    mimeType: uploadCheck.detectedMime,
  });

  const presigned = await createPresignedPutUrl({
    config: r2Config,
    visibility: keyInfo.visibility,
    objectKey: keyInfo.objectKey,
    contentType: uploadCheck.detectedMime,
    contentLength,
    sha256Base64,
  });

  const expiresAt = Timestamp.fromMillis(
    Date.now() + presigned.expiresInSeconds * 1000
  );

  await db
    .collection("media_uploads")
    .doc(keyInfo.uploadId)
    .set({
      uploadId: keyInfo.uploadId,
      uid: decoded.uid,
      deviceId: deviceId || null,
      isAnonymous,
      scope,
      visibility: keyInfo.visibility,
      bucket: getBucketForVisibility(r2Config, keyInfo.visibility),
      objectKey: keyInfo.objectKey,
      storageRef: keyInfo.storageRef,
      expectedContentType: uploadCheck.detectedMime,
      expectedContentLength: contentLength,
      status: "pending",
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      expiresAt,
    });

  return NextResponse.json({
    ok: true,
    uploadId: keyInfo.uploadId,
    uploadUrl: presigned.uploadUrl,
    requiredHeaders: presigned.requiredHeaders,
    expiresInSeconds: presigned.expiresInSeconds,
    visibility: keyInfo.visibility,
    storageRef: keyInfo.storageRef,
  });
}
