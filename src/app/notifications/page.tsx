import { AdminShell } from "@/components/AdminShell";
import { NotificationsManager } from "@/components/NotificationsManager";
import { requireAdminSession } from "@/lib/firebase/session";
import { listBins, listNotifications } from "@/lib/services/admin-data.service";

export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  await requireAdminSession();
  const [notifications, bins] = await Promise.all([
    listNotifications(),
    listBins(),
  ]);

  return (
    <AdminShell
      title="إدارة الإشعارات والتنبيهات"
      subtitle="متابعة الإشعارات التلقائية وإرسال تنبيهات مجتمعية أو جغرافية لمستخدمي إطعام"
    >
      <NotificationsManager
        initialNotifications={notifications}
        bins={bins}
      />
    </AdminShell>
  );
}
