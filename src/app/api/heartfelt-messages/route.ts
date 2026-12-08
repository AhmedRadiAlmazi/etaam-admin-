import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminFirestore, verifyAdminRequest } from "@/lib/firebase/admin";
import { ADMIN_CACHE_TAGS } from "@/lib/services/admin-data.service";
import { logAdminAction } from "@/lib/services/audit-log.service";
import {
  DEFAULT_HEARTFELT_MESSAGES,
  type HeartfeltMessageKey,
  type HeartfeltMessagesMap,
} from "@/types";

export async function PUT(request: Request) {
  const admin = await verifyAdminRequest(request.headers.get("authorization"));
  if (!admin) {
    return NextResponse.json({ error: "غير مصرح لك بهذه العملية" }, { status: 401 });
  }

  const db = getAdminFirestore();
  if (!db) {
    return NextResponse.json({ error: "Firebase Admin SDK غير مهيأ" }, { status: 503 });
  }

  const body = (await request.json().catch(() => null)) as {
    heartfeltMessages?: Record<string, unknown>;
  } | null;

  const raw = body?.heartfeltMessages;
  if (!raw || typeof raw !== "object") {
    return NextResponse.json(
      { error: "بيانات الرسائل القلبية غير صالحة" },
      { status: 400 }
    );
  }

  const sanitized: HeartfeltMessagesMap = { ...DEFAULT_HEARTFELT_MESSAGES };
  (Object.keys(DEFAULT_HEARTFELT_MESSAGES) as HeartfeltMessageKey[]).forEach(
    (key) => {
      const entry = raw[key] as Record<string, unknown> | undefined;
      if (entry && typeof entry === "object") {
        const title =
          typeof entry.title === "string" && entry.title.trim()
            ? entry.title.trim().slice(0, 140)
            : DEFAULT_HEARTFELT_MESSAGES[key].title;
        const msgBody =
          typeof entry.body === "string" && entry.body.trim()
            ? entry.body.trim().slice(0, 500)
            : DEFAULT_HEARTFELT_MESSAGES[key].body;
        sanitized[key] = {
          enabled: Boolean(entry.enabled),
          title,
          body: msgBody,
        };
      }
    }
  );

  await db
    .collection("app_settings")
    .doc("global")
    .set(
      {
        heartfeltMessages: sanitized,
        updatedAt: FieldValue.serverTimestamp(),
        updatedBy: admin.uid,
      },
      { merge: true }
    );

  await logAdminAction({
    admin,
    action: "update",
    resource: "notification",
    resourceId: "heartfelt_messages",
    summary: "تحديث نصوص وإعدادات الرسائل القلبية التلقائية للتطبيق",
  });

  revalidateTag(ADMIN_CACHE_TAGS.settings);
  return NextResponse.json({ ok: true });
}
