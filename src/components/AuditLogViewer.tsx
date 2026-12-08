"use client";

import { useMemo, useState } from "react";
import {
  ClipboardList,
  Search,
  ShieldCheck,
  Clock,
  Filter,
  Download,
} from "lucide-react";
import { exportRowsToCsv } from "@/lib/utils/csv-export";
import { SearchableSelect } from "./SearchableSelect";
import {
  AUDIT_ACTION_LABELS_AR,
  AUDIT_RESOURCE_LABELS_AR,
  type AuditAction,
  type AuditLogRecord,
  type AuditResource,
} from "@/types";

const ACTION_BADGE_CLASS: Record<AuditAction, string> = {
  create: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  update: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  delete: "bg-rose-500/15 text-rose-700 dark:text-rose-300",
  broadcast: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  resolve: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300",
};

function formatDateTimeAr(iso: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("ar-SA", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(d);
}

export function AuditLogViewer({ logs }: { logs: AuditLogRecord[] }) {
  const [query, setQuery] = useState("");
  const [resourceFilter, setResourceFilter] = useState<string>("all");
  const [actionFilter, setActionFilter] = useState<string>("all");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return logs.filter((log) => {
      if (resourceFilter !== "all" && log.resource !== resourceFilter) {
        return false;
      }
      if (actionFilter !== "all" && log.action !== actionFilter) {
        return false;
      }
      if (!q) return true;
      return (
        log.summary.toLowerCase().includes(q) ||
        log.actorName.toLowerCase().includes(q) ||
        log.actorEmail.toLowerCase().includes(q) ||
        log.resourceId.toLowerCase().includes(q)
      );
    });
  }, [logs, query, resourceFilter, actionFilter]);

  function handleExportCsv() {
    exportRowsToCsv(
      "etaam-audit-logs",
      [
        { header: "التاريخ", value: (l) => l.createdAt },
        { header: "المشرف", value: (l) => l.actorName },
        { header: "البريد", value: (l) => l.actorEmail },
        { header: "القسم", value: (l) => AUDIT_RESOURCE_LABELS_AR[l.resource] ?? l.resource },
        { header: "الإجراء", value: (l) => AUDIT_ACTION_LABELS_AR[l.action] ?? l.action },
        { header: "معرف العنصر", value: (l) => l.resourceId },
        { header: "التفاصيل", value: (l) => l.summary },
      ],
      filtered
    );
  }

  return (
    <div className="space-y-6">
      {/* Filter Bar */}
      <div className="etaam-card p-5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6 relative">
            <Search className="h-4 w-4 text-etaam-ink-muted absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ابحث باسم المشرف، البريد، الوصف، أو المعرّف..."
              className="etaam-input pr-10"
            />
          </div>
          <div className="md:col-span-3">
            <SearchableSelect
              value={resourceFilter}
              onChange={setResourceFilter}
              options={[
                { value: "all", label: "كل الأقسام" },
                ...(Object.keys(AUDIT_RESOURCE_LABELS_AR) as AuditResource[]).map(
                  (key) => ({
                    value: key,
                    label: AUDIT_RESOURCE_LABELS_AR[key],
                  })
                ),
              ]}
              ariaLabel="تصفية حسب القسم"
            />
          </div>
          <div className="md:col-span-3">
            <SearchableSelect
              value={actionFilter}
              onChange={setActionFilter}
              options={[
                { value: "all", label: "كل الإجراءات" },
                ...(Object.keys(AUDIT_ACTION_LABELS_AR) as AuditAction[]).map(
                  (key) => ({
                    value: key,
                    label: AUDIT_ACTION_LABELS_AR[key],
                  })
                ),
              ]}
              ariaLabel="تصفية حسب الإجراء"
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 mt-3 pt-3 border-t border-etaam-border/60 text-xs text-etaam-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <Filter className="h-3.5 w-3.5" />
            <span>
              عرض <strong className="text-etaam-ink">{filtered.length}</strong> من
              أصل {logs.length} عملية مسجلة
            </span>
          </span>
          <div className="flex items-center gap-3">
            <span>السجل للقراءة فقط ولا يمكن حذفه أو تعديله</span>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filtered.length === 0}
              className="etaam-btn-secondary py-1.5 px-3 text-xs"
            >
              <Download className="h-3.5 w-3.5" />
              <span>تصدير CSV ({filtered.length})</span>
            </button>
          </div>
        </div>
      </div>

      {/* Audit Timeline Table */}
      <div className="etaam-card overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <div className="h-12 w-12 rounded-2xl bg-etaam-light text-etaam-primary flex items-center justify-center mx-auto mb-3">
              <ClipboardList className="h-6 w-6" />
            </div>
            <p className="text-sm font-bold text-etaam-ink">
              لا توجد عمليات مسجلة مطابقة للبحث
            </p>
            <p className="text-xs text-etaam-ink-muted mt-1">
              سيتم تسجيل كل عملية إضافة أو تعديل أو حذف يقوم بها المشرفون هنا
              تلقائياً.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="bg-etaam-canvas/70 border-b border-etaam-border text-xs text-etaam-ink-muted">
                <tr>
                  <th className="py-3.5 px-4 font-bold">الوقت</th>
                  <th className="py-3.5 px-4 font-bold">المشرف</th>
                  <th className="py-3.5 px-4 font-bold">الإجراء</th>
                  <th className="py-3.5 px-4 font-bold">القسم</th>
                  <th className="py-3.5 px-4 font-bold">التفاصيل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-etaam-border/60">
                {filtered.map((log) => (
                  <tr
                    key={log.id}
                    className="hover:bg-etaam-canvas/40 transition-colors"
                  >
                    <td className="py-3.5 px-4 whitespace-nowrap text-xs text-etaam-ink-muted">
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 shrink-0" />
                        <span>{formatDateTimeAr(log.createdAt)}</span>
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="h-4 w-4 text-etaam-primary shrink-0" />
                        <div className="min-w-0">
                          <p className="font-bold text-etaam-ink text-xs truncate">
                            {log.actorName}
                          </p>
                          <p className="text-[11px] text-etaam-ink-muted truncate">
                            {log.actorRole === "super_admin"
                              ? "مدير عام"
                              : "مشرف"}
                            {log.actorEmail ? ` • ${log.actorEmail}` : ""}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold ${
                          ACTION_BADGE_CLASS[log.action] ??
                          "bg-etaam-soft text-etaam-ink"
                        }`}
                      >
                        {AUDIT_ACTION_LABELS_AR[log.action] ?? log.action}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-xs font-semibold text-etaam-ink">
                      {AUDIT_RESOURCE_LABELS_AR[log.resource] ?? log.resource}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-etaam-ink leading-relaxed">
                      <p>{log.summary}</p>
                      {log.resourceId ? (
                        <p className="text-[11px] text-etaam-ink-muted font-mono mt-0.5">
                          ID: {log.resourceId}
                        </p>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
