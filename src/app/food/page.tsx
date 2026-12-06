import { AdminShell } from "@/components/AdminShell";
import { FoodManager } from "@/components/FoodManager";
import { requireAdminSession } from "@/lib/firebase/session";
import { listRecentFoodItems } from "@/lib/services/admin-data.service";

export const dynamic = "force-dynamic";

export default async function FoodPage() {
  await requireAdminSession();
  const items = await listRecentFoodItems();

  return (
    <AdminShell
      title="إدارة إعلانات الطعام"
      subtitle="متابعة الوجبات المنشورة وتصفيتها وتحديث حالتها مباشرة في Firestore"
    >
      <FoodManager initialItems={items} />
    </AdminShell>
  );
}
