import { AdminPageFrame } from "@/components/AdminPageFrame";
import { UsersManager } from "@/components/UsersManager";
import { requireAdminSession } from "@/lib/firebase/session";
import {
  listAdminUsers,
  listDevices,
} from "@/lib/services/admin-data.service";

export const dynamic = "force-dynamic";

export default async function UsersPage() {
  await requireAdminSession();
  const [admins, devices] = await Promise.all([
    listAdminUsers(),
    listDevices(),
  ]);

  return (
    <AdminPageFrame
      title="الأجهزة المثبّتة وحسابات الإدارة"
      subtitle="متابعة عدد الأجهزة المثبّت فيها التطبيق وحالة الحساب (بحساب / بدون حساب)، وإدارة صلاحيات المشرفين"
    >
      <UsersManager initialAdmins={admins} initialDevices={devices} />
    </AdminPageFrame>
  );
}
