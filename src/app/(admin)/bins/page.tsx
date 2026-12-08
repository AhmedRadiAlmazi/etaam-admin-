import { AdminPageFrame } from "@/components/AdminPageFrame";
import { BinsManager } from "@/components/BinsManager";
import { requireAdminSession } from "@/lib/firebase/session";
import { listBins } from "@/lib/services/admin-data.service";

export const dynamic = "force-dynamic";

export default async function BinsPage() {
  await requireAdminSession();
  const bins = await listBins();

  return (
    <AdminPageFrame
      title="إدارة الحاويات ومواقعها الجغرافية"
      subtitle="أضف وعدّل مواقع الحاويات مباشرة عبر خريطة OpenStreetMap"
    >
      <BinsManager initialBins={bins} />
    </AdminPageFrame>
  );
}
