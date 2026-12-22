import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import {
  getAdminAuth,
  getAdminFirestore,
  verifyAppCheckHeader,
} from "@/lib/firebase/admin";
import {
  extractHashedIp,
  logSecurityEvent,
} from "@/lib/services/security-monitor.service";
import { detectImageMimeFromBytes } from "@/lib/utils/upload-validator";
import {
  buildPublicMediaUrl,
  deleteR2Object,
  getR2Config,
  inspectUploadedR2Object,
  type MediaVisibility,
} from "@/lib/storage/r2.client";

/**
 * Post-upload server-side verification:
 * Confirms the object exists in R2, matches expected size and real binary magic bytes
 * (closing TOCTOU spoofing), deletes invalid objects immediately, and returns the
 * final public CDN URL (public bucket) or private storage reference (private bucket).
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

  const appCheck = await verifyAppCheckHeader(
    request.headers.get("x-firebase-appcheck")
  );
  if (!appCheck.valid && !appCheck.allowed) {
    return NextResponse.json(
      { error: "فشل التحقق من أصالة التطبيق (App Check)." },
      { status: 403 }
    );
  }

  const authHeader = request.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return NextResponse.json(
      { error: "مطلوب رمز مصادقة Firebase صالح." },
      { status: 401 }
    );
  }

  let decoded;
  try {
    decoded = await adminAuth.verifyIdToken(authHeader.slice(7).trim(), true);
  } catch {
    return NextResponse.json(
      { error: "رمز المصادقة غير صالح أو منتهي الصلاحية." },
      { status: 401 }
    );
  }

  const body = (await request.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  const uploadId =
    typeof body?.uploadId === "string" ? body.uploadId.trim() : "";
  if (!uploadId || !/^[a-zA-Z0-9_-]{8,64}$/.test(uploadId)) {
    return NextResponse.json({ error: "معرّف الرفع غير صالح." }, { status: 400 });
  }

  const docRef = db.collection("media_uploads").doc(uploadId);
  const snap = await docRef.get();
  if (!snap.exists) {
    return NextResponse.json(
      { error: "تذكرة الرفع غير موجودة." },
      { status: 404 }
    );
  }

  const ticket = snap.data() ?? {};
  if (ticket.uid !== decoded.uid) {
    return NextResponse.json(
      { error: "غير مصرح بتأكيد هذا الرفع." },
      { status: 403 }
    );
  }

  const visibility = (
    ticket.visibility === "private" ? "private" : "public"
  ) as MediaVisibility;
  const objectKey = String(ticket.objectKey ?? "");
  const storageRef = String(ticket.storageRef ?? "");
  const expectedContentType = String(ticket.expectedContentType ?? "");
  const expectedContentLength = Number(ticket.expectedContentLength ?? 0);

  // Idempotent return if already confirmed/attached
  if (ticket.status === "confirmed" || ticket.status === "attached") {
    const imageUrl =
      visibility === "public"
        ? buildPublicMediaUrl(r2Config, objectKey)
        : storageRef;
    return NextResponse.json({
      ok: true,
      uploadId,
      visibility,
      imageUrl,
      imagePath: storageRef,
    });
  }

  if (ticket.status !== "pending") {
    return NextResponse.json(
      { error: "انتهت صلاحية تذكرة الرفع أو تم رفضها." },
      { status: 409 }
    );
  }

  // Inspect actual uploaded bytes inside Cloudflare R2
  const inspected = await inspectUploadedR2Object({
    config: r2Config,
    visibility,
    objectKey,
  });

  if (!inspected.exists) {
    return NextResponse.json(
      { error: "لم يتم العثور على الملف المرفوع في التخزين." },
      { status: 404 }
    );
  }

  const actualMime = detectImageMimeFromBytes(inspected.headerBytes);
  const sizeMismatch =
    inspected.contentLength <= 0 ||
    inspected.contentLength !== expectedContentLength;
  const mimeMismatch = !actualMime || actualMime !== expectedContentType;

  if (sizeMismatch || mimeMismatch) {
    await deleteR2Object({
      config: r2Config,
      visibility,
      objectKey,
    }).catch(() => undefined);

    await docRef.update({
      status: "rejected",
      rejectionReason: mimeMismatch
        ? "magic_bytes_mismatch"
        : "content_length_mismatch",
      updatedAt: FieldValue.serverTimestamp(),
    });

    await logSecurityEvent(db, {
      eventType: "upload_rejected",
      severity: "high",
      uid: decoded.uid,
      isAnonymous: decoded.firebase?.sign_in_provider === "anonymous",
      operation: "media_confirm",
      reason: mimeMismatch
        ? "r2_object_magic_bytes_mismatch"
        : "r2_object_size_mismatch",
      metadata: {
        uploadId,
        expectedContentLength,
        actualContentLength: inspected.contentLength,
        expectedContentType,
        actualMime: actualMime ?? "unknown",
        ipHash: hashedIp,
      },
    });

    return NextResponse.json(
      { error: "تم رفض الملف لأن محتواه الحقيقي لا يطابق الصورة المصرّح بها." },
      { status: 400 }
    );
  }

  const linkedDocPath =
    typeof body?.linkedDocPath === "string"
      ? body.linkedDocPath.trim().slice(0, 200)
      : null;

  await docRef.update({
    status: linkedDocPath ? "attached" : "confirmed",
    actualContentLength: inspected.contentLength,
    actualContentType: actualMime,
    ...(linkedDocPath ? { linkedDocPath } : {}),
    confirmedAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  const imageUrl =
    visibility === "public"
      ? buildPublicMediaUrl(r2Config, objectKey)
      : storageRef;

  return NextResponse.json({
    ok: true,
    uploadId,
    visibility,
    imageUrl,
    imagePath: storageRef,
  });
}
