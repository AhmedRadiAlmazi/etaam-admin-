import { AdminPageFrame } from "@/components/AdminPageFrame";
import { CategoriesManager } from "@/components/CategoriesManager";
import { requireAdminSession } from "@/lib/firebase/session";
import { listCategories } from "@/lib/services/admin-data.service";

export const dynamic = "force-dynamic";

export default async function CategoriesPage() {
  await requireAdminSession();
  const categories = await listCategories();

  return (
    <AdminPageFrame
      title="إدارة تصنيفات الطعام وشروط السلامة"
      subtitle="أضف التصنيفات وحدد مدة الصلاحية ومتطلبات التبريد لكل تصنيف"
    >
      <CategoriesManager initialCategories={categories} />
    </AdminPageFrame>
  );
}
