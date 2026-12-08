import { AdminPageFrame } from "@/components/AdminPageFrame";
import { NotificationsHub } from "@/components/NotificationsHub";
import { requireAdminSession } from "@/lib/firebase/session";
import {
  getAppSettings,
  listBins,
  listNotifications,
} from "@/lib/services/admin-data.service";
import { DEFAULT_HEARTFELT_MESSAGES } from "@/types";

export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  await requireAdminSession();
  const [notifications, bins, settings] = await Promise.all([
    listNotifications(),
    listBins(),
    getAppSettings(),
  ]);

  return (
    <AdminPageFrame
      title="إدارة الإشعارات والرسائل القلبية"
      subtitle="إرسال التنبيهات الجغرافية والمجتمعية، وتخصيص نصوص الرسائل القلبية التلقائية وإشعارات الاعتذار والتحذير"
    >
      <NotificationsHub
        initialNotifications={notifications}
        bins={bins}
        initialHeartfeltMessages={
          settings?.heartfeltMessages ?? DEFAULT_HEARTFELT_MESSAGES
        }
      />
    </AdminPageFrame>
  );
}
