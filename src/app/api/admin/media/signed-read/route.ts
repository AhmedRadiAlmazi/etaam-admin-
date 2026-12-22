import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  verifyAdminRequest,
  verifyAdminSessionCookie,
} from "@/lib/firebase/admin";
import {
  createPresignedGetUrl,
  getR2Config,
  parseR2StorageRef,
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
 * Issues a short-lived Presigned GET URL for Admins to view private support attachments.
 */
export async function GET(request: Request) {
  const admin = await authenticateAdmin(request);
  if (!admin) {
    return NextResponse.json(
      { error: "غير مصرح لك بهذه العملية." },
      { status: 401 }
    );
  }

  const r2Config = getR2Config();
  if (!r2Config) {
    return NextResponse.json(
      { error: "خدمة التخزين Cloudflare R2 غير مهيأة على الخادم." },
      { status: 503 }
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
