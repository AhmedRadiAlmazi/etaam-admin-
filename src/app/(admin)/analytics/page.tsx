import { AdminPageFrame } from "@/components/AdminPageFrame";
import { ImpactAnalyticsView } from "@/components/ImpactAnalyticsView";
import { requireAdminSession } from "@/lib/firebase/session";
import {
  listBins,
  listPartners,
  listRecentFoodItems,
} from "@/lib/services/admin-data.service";

export const dynamic = "force-dynamic";

export default async function AnalyticsPage() {
  await requireAdminSession();
  const [bins, items, partners] = await Promise.all([
    listBins(),
    listRecentFoodItems(),
    listPartners(),
  ]);

  return (
    <AdminPageFrame
      title="الخريطة الحرارية وتقارير الأثر"
      subtitle="تحليل كثافة التبرع ومناطق الاحتياج حسب الأحياء، وتصدير تقارير الأثر الشهرية بصيغ PDF و Excel و CSV"
    >
      <ImpactAnalyticsView bins={bins} items={items} partners={partners} />
    </AdminPageFrame>
  );
}
