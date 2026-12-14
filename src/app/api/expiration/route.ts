import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  getAdminFirestore,
  getAdminMessaging,
  verifyAdminRequest,
  verifyAdminSessionCookie,
} from "@/lib/firebase/admin";
import {
  getAppSettings,
  listBackgroundJobs,
  listCategories,
  listExpirationAuditLogs,
  listRecentFoodItems,
} from "@/lib/services/admin-data.service";
import { runExpirationSweep } from "@/lib/services/expiration.service";

async function authenticateAdmin(request: Request) {
  let admin = await verifyAdminRequest(request.headers.get("authorization"));
  if (!admin) {
    const cookieStore = await cookies();
    admin = await verifyAdminSessionCookie(
      cookieStore.get(ADMIN_SESSION_COOKIE)?.value
    );
  }
  return admin;
}

export async function GET(request: Request) {
  const admin = await authenticateAdmin(request);
  if (!admin) {
    return NextResponse.json({ error: "غير مصرح لك بهذه العملية" }, { status: 401 });
  }

  const db = getAdminFirestore();
  if (!db) {
    return NextResponse.json({ error: "Firebase Admin SDK غير مهيأ" }, { status: 503 });
  }

  // Opportunistic lease-guarded expiration sweep so the dashboard always reflects live expirations
  const sweep = await runExpirationSweep(db, {
    messaging: getAdminMessaging(),
    respectLease: true,
  }).catch(() => null);

  const [categories, foodItems, settings, jobs, auditLogs] = await Promise.all([
    listCategories(),
    listRecentFoodItems(200),
    getAppSettings(),
    listBackgroundJobs(80),
    listExpirationAuditLogs(80),
  ]);

  return NextResponse.json({
    ok: true,
    role: admin.role,
    sweep,
    categories,
    foodItems,
    defaultFoodExpiryMinutes: settings?.defaultFoodExpiryMinutes ?? 240,
    maxPendingDepositMinutes: settings?.maxPendingDepositMinutes ?? 60,
    jobs,
    auditLogs,
  });
}
