import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import {
  getAdminFirestore,
  getAdminMessaging,
  verifyAdminRequest,
} from "@/lib/firebase/admin";
import { ADMIN_CACHE_TAGS } from "@/lib/services/admin-data.service";
import { logAdminAction } from "@/lib/services/audit-log.service";
import {
  retryBackgroundJob,
  runExpirationSweep,
} from "@/lib/services/expiration.service";

/**
 * Supports:
 * - `{ action: "sweep" }`: Run an immediate expiration & retry sweep.
 * - `{ action: "retry", jobId: "..." }`: Retry a specific failed background job.
 */
export async function POST(request: Request) {
  const admin = await verifyAdminRequest(request.headers.get("authorization"));
  if (!admin) {
    return NextResponse.json({ error: "غير مصرح لك بهذه العملية" }, { status: 401 });
  }

  const db = getAdminFirestore();
  if (!db) {
    return NextResponse.json({ error: "Firebase Admin SDK غير مهيأ" }, { status: 503 });
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) {
    return NextResponse.json({ error: "صيغة الطلب غير صالحة" }, { status: 400 });
  }

  const action = body.action === "retry" ? "retry" : "sweep";

  if (action === "retry") {
    const jobId = typeof body.jobId === "string" ? body.jobId.trim() : "";
    if (!jobId || jobId.includes("/")) {
      return NextResponse.json({ error: "معرف المهمة غير صالح" }, { status: 400 });
    }

    const succeeded = await retryBackgroundJob(db, getAdminMessaging(), jobId);
    await logAdminAction({
      admin,
      action: "update",
      resource: "expiration",
      resourceId: jobId,
      summary: succeeded
        ? `إعادة محاولة المهمة الخلفية (${jobId}) بنجاح`
        : `إعادة محاولة المهمة الخلفية (${jobId}) — لا تزال فاشلة`,
      newValue: { jobId, succeeded },
    });

    if (succeeded) {
      revalidateTag(ADMIN_CACHE_TAGS.bins);
    }

    return NextResponse.json({ ok: true, jobId, succeeded });
  }

  const result = await runExpirationSweep(db, {
    messaging: getAdminMessaging(),
    respectLease: false,
  });

  await logAdminAction({
    admin,
    action: "update",
    resource: "expiration",
    resourceId: "manual_sweep",
    summary: `تشغيل فحص الصلاحية يدوياً: انتهت ${result.totalExpired} وجبة، إعادة محاولة ${result.retriedSucceeded}/${result.retriedJobs} مهام`,
    newValue: { ...result },
  });

  if (result.binsDecremented > 0) {
    revalidateTag(ADMIN_CACHE_TAGS.bins);
  }

  return NextResponse.json({ ok: true, result });
}
