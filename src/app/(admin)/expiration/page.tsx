import { AdminPageFrame } from "@/components/AdminPageFrame";
import { ExpirationManager } from "@/components/ExpirationManager";
import { getAdminFirestore, getAdminMessaging } from "@/lib/firebase/admin";
import { requireAdminSession } from "@/lib/firebase/session";
import {
  getAppSettings,
  listBackgroundJobs,
  listCategories,
  listExpirationAuditLogs,
  listRecentFoodItems,
} from "@/lib/services/admin-data.service";
import { runExpirationSweep } from "@/lib/services/expiration.service";

export const dynamic = "force-dynamic";

export default async function ExpirationPage() {
  const admin = await requireAdminSession();

  const db = getAdminFirestore();
  if (db) {
    // Opportunistic lease-guarded sweep so the admin always sees up-to-date expirations
    await runExpirationSweep(db, {
      messaging: getAdminMessaging(),
      respectLease: true,
    }).catch(() => null);
  }

  const [categories, foodItems, settings, jobs, auditLogs] = await Promise.all([
    listCategories(),
    listRecentFoodItems(200),
    getAppSettings(),
    listBackgroundJobs(80),
    listExpirationAuditLogs(80),
  ]);

  return (
    <AdminPageFrame
      title="إدارة صلاحية الطعام"
      subtitle="تهيئة سياسات انتهاء الصلاحية حسب التصنيف، تخصيص مدة كل منشور على حدة، مراقبة الوقت المتبقي، وإدارة المهام الخلفية وسجل التغييرات"
    >
      <ExpirationManager
        initialCategories={categories}
        initialFoodItems={foodItems}
        initialSystemDefaultMinutes={settings?.defaultFoodExpiryMinutes ?? 240}
        initialJobs={jobs}
        initialAuditLogs={auditLogs}
        adminRole={admin.role}
      />
    </AdminPageFrame>
  );
}
