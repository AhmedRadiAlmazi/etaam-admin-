import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import {
  getAdminAuth,
  getAdminFirestore,
  verifyAdminRequest,
} from "@/lib/firebase/admin";
import { logAdminAction } from "@/lib/services/audit-log.service";

export async function POST(request: Request) {
  const admin = await verifyAdminRequest(request.headers.get("authorization"));
  if (!admin || admin.role !== "super_admin") {
    return NextResponse.json(
      { error: "فقط المدير العام (super_admin) يمكنه إضافة مديرين" },
      { status: 403 }
    );
  }

  const auth = getAdminAuth();
  const db = getAdminFirestore();
  if (!auth || !db) {
    return NextResponse.json({ error: "Firebase Admin SDK غير مهيأ" }, { status: 503 });
  }

  const body = (await request.json()) as Record<string, unknown>;
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const displayName =
    typeof body.displayName === "string" ? body.displayName.trim() : "مشرف إطعام";
  const role = body.role === "super_admin" ? "super_admin" : "moderator";

  if (!email) {
    return NextResponse.json({ error: "البريد الإلكتروني مطلوب" }, { status: 400 });
  }

  try {
    const userRecord = await auth.getUserByEmail(email);
    await db.collection("admin_users").doc(userRecord.uid).set(
      {
        email: userRecord.email,
        displayName,
        role,
        isActive: true,
        createdAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
    await logAdminAction({
      admin,
      action: "create",
      resource: "user",
      resourceId: userRecord.uid,
      summary: `إضافة مشرف جديد: ${userRecord.email} (${role})`,
    });
    return NextResponse.json({ uid: userRecord.uid }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "لم يتم العثور على مستخدم بهذا البريد في Firebase Authentication" },
      { status: 404 }
    );
  }
}

export async function PATCH(request: Request) {
  const admin = await verifyAdminRequest(request.headers.get("authorization"));
  if (!admin || admin.role !== "super_admin") {
    return NextResponse.json(
      { error: "فقط المدير العام (super_admin) يمكنه تعديل صلاحيات المديرين" },
      { status: 403 }
    );
  }

  const db = getAdminFirestore();
  if (!db) {
    return NextResponse.json({ error: "Firebase Admin SDK غير مهيأ" }, { status: 503 });
  }

  const body = (await request.json()) as Record<string, unknown>;
  const uid = typeof body.uid === "string" ? body.uid.trim() : "";
  if (!uid || uid === admin.uid) {
    return NextResponse.json(
      { error: "لا يمكن تعطيل حسابك الحالي أو معرف غير صالح" },
      { status: 400 }
    );
  }

  await db.collection("admin_users").doc(uid).update({
    isActive: Boolean(body.isActive),
  });

  await logAdminAction({
    admin,
    action: "update",
    resource: "user",
    resourceId: uid,
    summary: `${Boolean(body.isActive) ? "تفعيل" : "تعطيل"} حساب المشرف (${uid})`,
  });

  return NextResponse.json({ ok: true });
}
