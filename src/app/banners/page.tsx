import { AdminShell } from "@/components/AdminShell";
import { BannersManager } from "@/components/BannersManager";
import { requireAdminSession } from "@/lib/firebase/session";
import { listBanners } from "@/lib/services/admin-data.service";

export const dynamic = "force-dynamic";

export default async function BannersPage() {
  await requireAdminSession();
  const banners = await listBanners();

  return (
    <AdminShell
      title="إدارة البنرات والإعلانات"
      subtitle="تحكم كامل في البنرات الترحيبية والإعلانية المتحركة داخل الشاشة الرئيسية لتطبيق إطعام"
    >
      <BannersManager initialBanners={banners} />
    </AdminShell>
  );
}
