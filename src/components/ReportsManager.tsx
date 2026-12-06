"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { REPORT_REASON_LABELS_AR, type ReportRecord } from "@/types";
import { adminFetch } from "@/lib/utils/admin-fetch";

export function ReportsManager({
  initialReports,
}: {
  initialReports: ReportRecord[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function resolveReport(
    id: string,
    status: "resolved" | "dismissed",
    hideFoodItem: boolean
  ) {
    setError(null);
    setBusy(true);
    try {
      await adminFetch("/api/reports", {
        method: "PATCH",
        body: JSON.stringify({ id, status, hideFoodItem }),
      });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر معالجة البلاغ");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {error ? (
        <div className="rounded-xl bg-etaam-danger-light border border-etaam-danger/20 px-4 py-3 text-sm text-etaam-danger">
          {error}
        </div>
      ) : null}

      {initialReports.length === 0 ? (
        <div className="etaam-card p-12 flex flex-col items-center justify-center text-center">
          <div className="h-12 w-12 rounded-2xl bg-etaam-light text-etaam-primary flex items-center justify-center mb-3">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <p className="text-sm font-semibold text-etaam-ink">
            سجل البلاغات نظيف تماماً
          </p>
          <p className="text-xs text-etaam-ink-muted mt-1">
            لا توجد بلاغات مفتوحة بانتظار المراجعة حالياً.
          </p>
        </div>
      ) : (
        <div className="etaam-card overflow-x-auto">
          <table className="w-full text-sm text-right">
            <thead className="bg-etaam-soft/60 border-b border-etaam-border text-xs font-semibold text-etaam-ink-muted">
              <tr>
                <th className="py-3.5 px-5">معرف الإعلان</th>
                <th className="py-3.5 px-4">السبب</th>
                <th className="py-3.5 px-4">الملاحظات</th>
                <th className="py-3.5 px-4">الحالة</th>
                <th className="py-3.5 px-5">إجراء</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-etaam-border/60">
              {initialReports.map((rep) => (
                <tr
                  key={rep.id}
                  className="hover:bg-etaam-canvas/50 transition-colors"
                >
                  <td className="py-3.5 px-5 font-mono text-xs text-etaam-ink-muted">
                    {rep.foodItemId}
                  </td>
                  <td className="py-3.5 px-4 font-semibold text-etaam-ink">
                    {REPORT_REASON_LABELS_AR[rep.reason]}
                  </td>
                  <td className="py-3.5 px-4 text-etaam-ink-muted">
                    {rep.notes || "—"}
                  </td>
                  <td className="py-3.5 px-4">
                    <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-etaam-soft text-etaam-ink">
                      {rep.status}
                    </span>
                  </td>
                  <td className="py-3.5 px-5">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => resolveReport(rep.id, "resolved", true)}
                        className="text-xs font-semibold text-etaam-danger bg-etaam-danger-light px-2.5 py-1.5 rounded-lg hover:opacity-90 transition"
                      >
                        إخفاء الطعام وإغلاق
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => resolveReport(rep.id, "dismissed", false)}
                        className="text-xs font-medium text-etaam-ink-muted hover:text-etaam-ink px-2.5 py-1.5 rounded-lg border border-etaam-border"
                      >
                        رفض
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
