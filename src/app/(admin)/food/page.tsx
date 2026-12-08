import { AdminPageFrame } from "@/components/AdminPageFrame";
import { FoodManager } from "@/components/FoodManager";
import { requireAdminSession } from "@/lib/firebase/session";
import {
  listDevices,
  listRecentFoodItems,
} from "@/lib/services/admin-data.service";

export const dynamic = "force-dynamic";

export default async function FoodPage() {
  await requireAdminSession();
  const [items, devices] = await Promise.all([
    listRecentFoodItems(),
    listDevices({ includeFoodStats: false }),
  ]);

  return (
    <AdminPageFrame
      title="إدارة إعلانات الطعام"
      subtitle="اضغط على أي منشور لعرض صورته وكافة بياناته وهوية الناشر وجهازه، مع إمكانية تعديل الحالة أو حذف المنشورات الوهمية"
    >
      <FoodManager initialItems={items} devices={devices} />
    </AdminPageFrame>
  );
}
