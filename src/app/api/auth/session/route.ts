import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import {
  ADMIN_SESSION_COOKIE,
  ADMIN_SESSION_MAX_AGE_MS,
  getActiveAdminRole,
  getAdminAuth,
  getAdminFirestore,
} from "@/lib/firebase/admin";

export async function POST(request: Request) {
  const auth = getAdminAuth();
  const db = getAdminFirestore();
  if (!auth || !db) {
    return NextResponse.json(
      { error: "Firebase Admin SDK غير مهيأ" },
      { status: 503 }
    );
  }

  try {
    const body = (await request.json()) as { idToken?: string };
    const idToken = typeof body.idToken === "string" ? body.idToken : "";
    if (!idToken) {
      return NextResponse.json({ error: "رمز الجلسة مطلوب" }, { status: 400 });
    }

    const decoded = await auth.verifyIdToken(idToken);
    const admin = await getActiveAdminRole(decoded.uid);
    if (!admin) {
      return NextResponse.json(
        { error: "هذا الحساب غير مخوّل للوصول إلى لوحة الإدارة." },
        { status: 403 }
      );
    }

    const sessionCookie = await auth.createSessionCookie(idToken, {
      expiresIn: ADMIN_SESSION_MAX_AGE_MS,
    });

    await db.collection("admin_users").doc(admin.uid).update({
      lastLoginAt: FieldValue.serverTimestamp(),
    });

    const response = NextResponse.json({ ok: true, role: admin.role });
    response.cookies.set(ADMIN_SESSION_COOKIE, sessionCookie, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: Math.floor(ADMIN_SESSION_MAX_AGE_MS / 1000),
    });

    return response;
  } catch {
    return NextResponse.json(
      { error: "تعذر إنشاء جلسة الإدارة" },
      { status: 401 }
    );
  }
}

export async function DELETE() {
  try {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
    const auth = getAdminAuth();
    if (sessionCookie && auth) {
      const decoded = await auth.verifySessionCookie(sessionCookie).catch(() => null);
      if (decoded?.uid) {
        await auth.revokeRefreshTokens(decoded.uid).catch(() => null);
      }
    }
  } catch {
    // Best-effort token revocation on sign-out
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(ADMIN_SESSION_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}
