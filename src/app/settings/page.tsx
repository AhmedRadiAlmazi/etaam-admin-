import { AdminShell } from "@/components/AdminShell";
import { SettingsManager } from "@/components/SettingsManager";
import { requireAdminSession } from "@/lib/firebase/session";
import { getAppSettings } from "@/lib/services/admin-data.service";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  await requireAdminSession();
  const settings = await getAppSettings();

  return (
    <AdminShell
      title="إعدادات التطبيق العامة"
      subtitle="حفظ الإعدادات مباشرة في مستند app_settings/global ليقرأها تطبيق Flutter فورياً"
    >
      <SettingsManager initialSettings={settings} />
    </AdminShell>
  );
}
