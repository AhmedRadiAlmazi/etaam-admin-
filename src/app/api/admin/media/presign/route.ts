import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import {
  ADMIN_SESSION_COOKIE,
  getAdminFirestore,
  verifyAdminRequest,
  verifyAdminSessionCookie,
} from "@/lib/firebase/admin";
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

const MAX_BANNER_BYTES = 3 * 1024 * 1024; // 3 MB

async function authenticateAdmin(request: Request) {
  const fromHeader = await verifyAdminRequest(
    request.headers.get("authorization")
  );
  if (fromHeader) return fromHeader;
  const cookieStore = await cookies();
  return verifyAdminSessionCookie(cookieStore.get(ADMIN_SESSION_COOKIE)?.value);
}

/**
 * Issues a short-lived R2 Presigned PUT URL for authenticated Admins
 * (currently used for uploading promotional/awareness banners directly from Admin UI).
 */
export async function POST(request: Request) {
  const admin = await authenticateAdmin(request);
  if (!admin) {
    return NextResponse.json(
      { error: "غير مصرح لك بهذه العملية." },
      { status: 401 }
    );
  }

  const db = getAdminFirestore();
  if (!db) {
    return NextResponse.json(
      { error: "Firebase Admin SDK غير مهيأ." },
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

  const body = (await request.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (!body) {
    return NextResponse.json({ error: "بيانات الطلب غير صالحة." }, { status: 400 });
  }

  const scope = body.scope === "banner" ? "banner" : null;
  if (!scope) {
    return NextResponse.json(
      { error: "نطاق رفع الصورة غير صالح." },
      { status: 400 }
    );
  }

  const contentLength = Number(body.contentLength ?? 0);
  const declaredContentType =
    typeof body.contentType === "string"
      ? body.contentType.trim().toLowerCase()
      : "";
  const magicBytesBase64 =
    typeof body.magicBytesBase64 === "string" ? body.magicBytesBase64.trim() : "";

  if (
    !Number.isInteger(contentLength) ||
    contentLength <= 0 ||
    contentLength > MAX_BANNER_BYTES
  ) {
    return NextResponse.json(
      { error: "حجم صورة البنر يجب ألا يتجاوز 3 ميجابايت." },
      { status: 400 }
    );
  }

  if (
    !ALLOWED_IMAGE_MIME_TYPES.includes(
      declaredContentType as AllowedImageMimeType
    )
  ) {
    return NextResponse.json(
      { error: "يُسمح فقط بصور JPEG و PNG و WebP." },
      { status: 400 }
    );
  }

  const headerBytes = magicBytesBase64
    ? Uint8Array.from(Buffer.from(magicBytesBase64, "base64"))
    : new Uint8Array(0);
  const uploadCheck = validateImageUpload({
    bytes: headerBytes,
    declaredContentType,
    maxBytes: MAX_BANNER_BYTES,
  });
  if (!uploadCheck.valid || !uploadCheck.detectedMime) {
    return NextResponse.json(
      { error: uploadCheck.reason ?? "محتوى الصورة غير صالح." },
      { status: 400 }
    );
  }

  const keyInfo = buildR2ObjectKey({
    scope: "banner",
    ownerId: admin.uid,
    mimeType: uploadCheck.detectedMime,
  });

  const presigned = await createPresignedPutUrl({
    config: r2Config,
    visibility: keyInfo.visibility,
    objectKey: keyInfo.objectKey,
    contentType: uploadCheck.detectedMime,
    contentLength,
  });

  await db
    .collection("media_uploads")
    .doc(keyInfo.uploadId)
    .set({
      uploadId: keyInfo.uploadId,
      uid: admin.uid,
      isAdminUpload: true,
      scope: "banner",
      visibility: keyInfo.visibility,
      bucket: getBucketForVisibility(r2Config, keyInfo.visibility),
      objectKey: keyInfo.objectKey,
      storageRef: keyInfo.storageRef,
      expectedContentType: uploadCheck.detectedMime,
      expectedContentLength: contentLength,
      status: "pending",
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      expiresAt: Timestamp.fromMillis(
        Date.now() + presigned.expiresInSeconds * 1000
      ),
    });

  return NextResponse.json({
    ok: true,
    uploadId: keyInfo.uploadId,
    uploadUrl: presigned.uploadUrl,
    requiredHeaders: presigned.requiredHeaders,
    expiresInSeconds: presigned.expiresInSeconds,
    storageRef: keyInfo.storageRef,
  });
}
