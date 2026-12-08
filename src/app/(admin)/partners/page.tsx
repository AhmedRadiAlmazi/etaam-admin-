import { AdminPageFrame } from "@/components/AdminPageFrame";
import { PartnersManager } from "@/components/PartnersManager";
import { requireAdminSession } from "@/lib/firebase/session";
import { listBins, listPartners } from "@/lib/services/admin-data.service";

export const dynamic = "force-dynamic";

export default async function PartnersPage() {
  await requireAdminSession();
  const [partners, bins] = await Promise.all([listPartners(), listBins()]);

  return (
    <AdminPageFrame
      title="بوابة الشركاء والمطاعم الموثّقة"
      subtitle="إدارة المطاعم والمخابز والأسر المنتجة المتعاونة، ومنح شارة «شريك موثّق» مع جدول الإيداع اليومي المتوقع"
    >
      <PartnersManager partners={partners} bins={bins} />
    </AdminPageFrame>
  );
}
