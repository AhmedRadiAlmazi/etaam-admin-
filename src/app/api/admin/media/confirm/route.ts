import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import {
  ADMIN_SESSION_COOKIE,
  getAdminFirestore,
  verifyAdminRequest,
  verifyAdminSessionCookie,
} from "@/lib/firebase/admin";
import { detectImageMimeFromBytes } from "@/lib/utils/upload-validator";
import {
  buildPublicMediaUrl,
  deleteR2Object,
  getR2Config,
  inspectUploadedR2Object,
  type MediaVisibility,
} from "@/lib/storage/r2.client";

async function authenticateAdmin(request: Request) {
  const fromHeader = await verifyAdminRequest(
    request.headers.get("authorization")
  );
  if (fromHeader) return fromHeader;
  const cookieStore = await cookies();
  return verifyAdminSessionCookie(cookieStore.get(ADMIN_SESSION_COOKIE)?.value);
}

/**
 * Post-upload verification for Admin banner uploads.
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
  if (ticket.isAdminUpload !== true) {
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

  if (ticket.status === "confirmed" || ticket.status === "attached") {
    return NextResponse.json({
      ok: true,
      uploadId,
      imageUrl: buildPublicMediaUrl(r2Config, objectKey),
      imagePath: storageRef,
    });
  }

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
  if (
    inspected.contentLength <= 0 ||
    inspected.contentLength !== expectedContentLength ||
    !actualMime ||
    actualMime !== expectedContentType
  ) {
    await deleteR2Object({
      config: r2Config,
      visibility,
      objectKey,
    }).catch(() => undefined);

    await docRef.update({
      status: "rejected",
      rejectionReason: "admin_upload_verification_failed",
      updatedAt: FieldValue.serverTimestamp(),
    });

    return NextResponse.json(
      { error: "تم رفض الصورة لأن محتواها الفعلي لا يطابق النوع أو الحجم المصرّح به." },
      { status: 400 }
    );
  }

  await docRef.update({
    status: "confirmed",
    actualContentLength: inspected.contentLength,
    actualContentType: actualMime,
    confirmedAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  return NextResponse.json({
    ok: true,
    uploadId,
    imageUrl: buildPublicMediaUrl(r2Config, objectKey),
    imagePath: storageRef,
  });
}
