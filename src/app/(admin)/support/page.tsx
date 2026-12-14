import { AdminPageFrame } from "@/components/AdminPageFrame";
import { SupportManager } from "@/components/SupportManager";
import { requireAdminSession } from "@/lib/firebase/session";
import {
  getAppSettings,
  listSupportChats,
} from "@/lib/services/admin-data.service";

export const dynamic = "force-dynamic";

export default async function SupportPage() {
  await requireAdminSession();
  const [chats, settings] = await Promise.all([
    listSupportChats(200),
    getAppSettings(),
  ]);

  return (
    <AdminPageFrame
      title="خدمة العملاء"
      subtitle="محادثات فورية بنمط واتساب مرتبطة بمعرّف الجهاز (hw_) مع إشعارات فورية للمستخدمين"
    >
      <SupportManager
        initialChats={chats}
        supportSettings={settings?.supportSettings}
      />
    </AdminPageFrame>
  );
}
