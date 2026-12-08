import { AdminPageFrame } from "@/components/AdminPageFrame";
import { ReportsManager } from "@/components/ReportsManager";
import { requireAdminSession } from "@/lib/firebase/session";
import { listReports } from "@/lib/services/admin-data.service";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  await requireAdminSession();
  const reports = await listReports();

  return (
    <AdminPageFrame
      title="إدارة البلاغات"
      subtitle="مراجعة بلاغات الطعام غير الموجود أو التالف وإغلاقها أو إخفاء الإعلان"
    >
      <ReportsManager initialReports={reports} />
    </AdminPageFrame>
  );
}
