import { AdminPageFrame } from "@/components/AdminPageFrame";
import { SettingsManager } from "@/components/SettingsManager";
import { requireAdminSession } from "@/lib/firebase/session";
import { getAppSettings } from "@/lib/services/admin-data.service";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const admin = await requireAdminSession();
  const settings = await getAppSettings();

  return (
    <AdminPageFrame
      title="إعدادات التطبيق العامة"
      subtitle="حفظ الإعدادات مباشرة في مستند app_settings/global ليقرأها تطبيق Flutter فورياً"
    >
      <SettingsManager
        initialSettings={settings}
        canEdit={admin.role === "super_admin"}
      />
    </AdminPageFrame>
  );
}
