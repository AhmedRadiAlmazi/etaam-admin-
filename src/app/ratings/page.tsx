import { AdminShell } from "@/components/AdminShell";
import { RatingsManager } from "@/components/RatingsManager";
import { requireAdminSession } from "@/lib/firebase/session";
import {
  listBins,
  listCategories,
  listDonorSummaries,
  listFoodRatings,
  listRecentFoodItems,
} from "@/lib/services/admin-data.service";

export const dynamic = "force-dynamic";

export default async function RatingsPage() {
  await requireAdminSession();
  const [items, donors, ratings, categories, bins] = await Promise.all([
    listRecentFoodItems(),
    listDonorSummaries(),
    listFoodRatings(),
    listCategories(),
    listBins(),
  ]);

  return (
    <AdminShell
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
    </AdminShell>
  );
}
