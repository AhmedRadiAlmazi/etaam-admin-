import { NextResponse } from "next/server";
import {
  getAdminAuth,
  getAdminFirestore,
  verifyAppCheckHeader,
} from "@/lib/firebase/admin";
import { verifyUserAndDeviceStanding } from "@/lib/services/media-auth.service";
import {
  createPresignedGetUrl,
  getR2Config,
  parseR2StorageRef,
} from "@/lib/storage/r2.client";

/**
 * Issues a short-lived Presigned GET URL for a private R2 support attachment.
 * Only the authenticated owner of `devices/{deviceId}` may read files under
 * `support/{deviceId}/...`.
 */
export async function GET(request: Request) {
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

  const { searchParams } = new URL(request.url);
  const rawRef = searchParams.get("ref")?.trim() ?? "";
  const parsed = parseR2StorageRef(rawRef);
  if (!parsed || parsed.visibility !== "private") {
    return NextResponse.json(
      { error: "مرجع الملف الخاص غير صالح." },
      { status: 400 }
    );
  }

  // Extract owner deviceId from `support/{deviceId}/{file}`
  const parts = parsed.objectKey.split("/");
  if (parts.length !== 3 || parts[0] !== "support" || !parts[1]) {
    return NextResponse.json(
      { error: "مسار الملف غير مصرح بالوصول إليه." },
      { status: 403 }
    );
  }
  const ownerDeviceId = parts[1];

  const standing = await verifyUserAndDeviceStanding(db, {
    uid: decoded.uid,
    deviceId: ownerDeviceId,
    requireDeviceOwnership: true,
  });
  if (!standing.allowed) {
    return NextResponse.json(
      { error: standing.errorAr ?? "غير مصرح بالوصول إلى هذا المرفق." },
      { status: standing.statusCode ?? 403 }
    );
  }

  const signed = await createPresignedGetUrl({
    config: r2Config,
    visibility: "private",
    objectKey: parsed.objectKey,
  });

  return NextResponse.json(
    {
      ok: true,
      url: signed.url,
      expiresInSeconds: signed.expiresInSeconds,
    },
    {
      headers: {
        "Cache-Control": "private, no-store",
      },
    }
  );
}
