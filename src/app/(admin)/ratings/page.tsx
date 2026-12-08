import { AdminPageFrame } from "@/components/AdminPageFrame";
import { RatingsManager } from "@/components/RatingsManager";
import { requireAdminSession } from "@/lib/firebase/session";
import {
  buildDonorSummaries,
  listBins,
  listCategories,
  listDevices,
  listFoodRatings,
  listRecentFoodItems,
} from "@/lib/services/admin-data.service";

export const dynamic = "force-dynamic";

export default async function RatingsPage() {
  await requireAdminSession();
  const [items, ratings, categories, bins, devices] = await Promise.all([
    listRecentFoodItems(),
    listFoodRatings(),
    listCategories(),
    listBins(),
    listDevices({ includeFoodStats: false }),
  ]);
  const donors = buildDonorSummaries(items, devices);

  return (
    <AdminPageFrame
      title="التقييمات وأصحاب الطعام"
      subtitle="فرز الأطعمة حسب تقييمات المستفيدين بعد الاستلام، ومعرفة أكثر الناشرين تميزاً وحالة حساباتهم"
    >
      <RatingsManager
        items={items}
        donors={donors}
        ratings={ratings}
        categories={categories}
        bins={bins}
      />
    </AdminPageFrame>
  );
}
