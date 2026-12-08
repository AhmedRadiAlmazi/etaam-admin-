import { AdminPageFrame } from "@/components/AdminPageFrame";
import { AuditLogViewer } from "@/components/AuditLogViewer";
import { requireAdminSession } from "@/lib/firebase/session";
import { listAuditLogs } from "@/lib/services/admin-data.service";

export const dynamic = "force-dynamic";

export default async function AuditPage() {
  await requireAdminSession();
  const logs = await listAuditLogs(200);

  return (
    <AdminPageFrame
      title="سجل تدقيق المشرفين (Audit Log)"
      subtitle="متابعة شفافة لجميع إجراءات تعديل الحاويات، الوجبات، البلاغات، الشركاء، والإعدادات مع هوية المشرف والوقت الدقيق"
    >
      <AuditLogViewer logs={logs} />
    </AdminPageFrame>
  );
}
