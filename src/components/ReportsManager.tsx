"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, Search, Download, Trash2, Pencil, X, LayoutGrid, List } from "lucide-react";
import {
  REPORT_REASON_LABELS_AR,
  type ReportReason,
  type ReportRecord,
  type ReportStatus,
} from "@/types";
import { adminFetch } from "@/lib/utils/admin-fetch";
import { exportRowsToCsv } from "@/lib/utils/csv-export";
import { SearchableSelect } from "./SearchableSelect";
import { useAdminFeedback } from "./AdminFeedbackProvider";

const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  open: "مفتوح",
  reviewed: "قيد المراجعة",
  resolved: "تم الحل",
  dismissed: "مرفوض",
};

export function ReportsManager({
  initialReports,
}: {
  initialReports: ReportRecord[];
}) {
  const router = useRouter();
  const { confirm, toast } = useAdminFeedback();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [reasonFilter, setReasonFilter] = useState<"all" | ReportReason>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | ReportStatus>("all");
  const [viewMode, setViewMode] = useState<"table" | "board">("table");
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropColumn, setDropColumn] = useState<ReportStatus | null>(null);
  const [editingReport, setEditingReport] = useState<ReportRecord | null>(null);
  const [editNotes, setEditNotes] = useState("");
  const [editStatus, setEditStatus] = useState<ReportStatus>("open");

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return initialReports.filter((rep) => {
      if (reasonFilter !== "all" && rep.reason !== reasonFilter) return false;
      if (statusFilter !== "all" && rep.status !== statusFilter) return false;
      if (!q) return true;
      return (
        rep.foodItemId.toLowerCase().includes(q) ||
        rep.binId.toLowerCase().includes(q) ||
        rep.notes.toLowerCase().includes(q) ||
        REPORT_REASON_LABELS_AR[rep.reason].toLowerCase().includes(q)
      );
    });
  }, [initialReports, searchQuery, reasonFilter, statusFilter]);

  function handleExportCsv() {
    exportRowsToCsv(
      "etaam-reports",
      [
        { header: "معرف البلاغ", value: (r) => r.id },
        { header: "معرف الإعلان", value: (r) => r.foodItemId },
        { header: "معرف الحاوية", value: (r) => r.binId },
        { header: "السبب", value: (r) => REPORT_REASON_LABELS_AR[r.reason] },
        { header: "الملاحظات", value: (r) => r.notes },
        { header: "الحالة", value: (r) => REPORT_STATUS_LABELS[r.status] ?? r.status },
        { header: "تاريخ البلاغ", value: (r) => r.createdAt },
      ],
      filteredReports
    );
  }

  async function resolveReport(
    id: string,
    status: ReportStatus,
    hideFoodItem: boolean
  ) {
    setError(null);
    setBusy(true);
    try {
      await adminFetch("/api/reports", {
        method: "PATCH",
        body: JSON.stringify({ id, status, hideFoodItem }),
      });
      toast.success(
        "تم تحديث البلاغ",
        hideFoodItem ? "تم إخفاء الطعام وإغلاق البلاغ فوراً." : "تم تحديث حالة البلاغ."
      );
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر معالجة البلاغ");
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingReport) return;
    setError(null);
    setBusy(true);
    try {
      await adminFetch("/api/reports", {
        method: "PATCH",
        body: JSON.stringify({
          id: editingReport.id,
          status: editStatus,
          notes: editNotes,
        }),
      });
      setEditingReport(null);
      toast.success("تم التعديل", "تم تحديث بيانات البلاغ بنجاح.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر تعديل البلاغ");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteReport(rep: ReportRecord) {
    const ok = await confirm({
      title: "حذف البلاغ نهائياً؟",
      description: `سيتم حذف سجل هذا البلاغ (${rep.foodItemId}) من قاعدة البيانات.`,
      confirmLabel: "نعم، حذف البلاغ",
      cancelLabel: "إلغاء",
      tone: "danger",
    });
    if (!ok) return;
    setError(null);
    setBusy(true);
    try {
      await adminFetch(`/api/reports?id=${encodeURIComponent(rep.id)}`, {
        method: "DELETE",
      });
      toast.success("تم الحذف", "تم حذف البلاغ بنجاح.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر حذف البلاغ");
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

      {/* Filter & Export Bar */}
      <div className="etaam-card p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
        <div className="sm:col-span-5 relative">
          <Search className="h-4 w-4 text-etaam-ink-muted absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="بحث بمعرف الإعلان، الحاوية، أو الملاحظات..."
            className="etaam-input pr-10"
          />
        </div>
        <div className="sm:col-span-3">
          <SearchableSelect
            value={reasonFilter}
            onChange={(val) => setReasonFilter(val as "all" | ReportReason)}
            options={[
              { value: "all", label: "كل الأسباب" },
              { value: "not_found", label: REPORT_REASON_LABELS_AR.not_found },
              { value: "spoiled", label: REPORT_REASON_LABELS_AR.spoiled },
              { value: "unsafe", label: REPORT_REASON_LABELS_AR.unsafe },
              { value: "other", label: REPORT_REASON_LABELS_AR.other },
            ]}
            ariaLabel="تصفية بسبب البلاغ"
          />
        </div>
        <div className="sm:col-span-2">
          <SearchableSelect
            value={statusFilter}
            onChange={(val) => setStatusFilter(val as "all" | ReportStatus)}
            options={[
              { value: "all", label: "كل الحالات" },
              { value: "open", label: "مفتوح" },
              { value: "reviewed", label: "قيد المراجعة" },
              { value: "resolved", label: "تم الحل" },
              { value: "dismissed", label: "مرفوض" },
            ]}
            ariaLabel="تصفية بحالة البلاغ"
          />
        </div>
        <div className="sm:col-span-2 flex items-center gap-2 justify-end">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredReports.length === 0}
            className="etaam-btn-secondary flex-1 justify-center px-2.5"
            title="تصدير CSV"
          >
            <Download className="h-4 w-4" />
            <span className="hidden xl:inline">CSV</span>
          </button>
          <div className="inline-flex items-center p-0.5 rounded-xl bg-etaam-canvas border border-etaam-border shrink-0">
            <button
              type="button"
              onClick={() => setViewMode("table")}
              aria-label="عرض جدولي"
              title="عرض جدولي"
              className={`p-2 rounded-lg transition-colors ${
                viewMode === "table"
                  ? "bg-etaam-primary text-white shadow-sm"
                  : "text-etaam-ink-muted hover:text-etaam-ink"
              }`}
            >
              <List className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("board")}
              aria-label="عرض لوحة متابعة"
              title="عرض لوحة متابعة (سحب وإفلات)"
              className={`p-2 rounded-lg transition-colors ${
                viewMode === "board"
                  ? "bg-etaam-primary text-white shadow-sm"
                  : "text-etaam-ink-muted hover:text-etaam-ink"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {filteredReports.length === 0 ? (
        <div className="etaam-card p-12 flex flex-col items-center justify-center text-center">
          <div className="h-12 w-12 rounded-2xl bg-etaam-light text-etaam-primary flex items-center justify-center mb-3">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <p className="text-sm font-semibold text-etaam-ink">
            {initialReports.length === 0
              ? "سجل البلاغات نظيف تماماً"
              : "لا توجد بلاغات مطابقة للفلاتر المحددة"}
          </p>
          <p className="text-xs text-etaam-ink-muted mt-1">
            {initialReports.length === 0
              ? "لا توجد بلاغات مفتوحة بانتظار المراجعة حالياً."
              : "جرّب تغيير معايير البحث أو الفلترة."}
          </p>
        </div>
      ) : viewMode === "board" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
          {(
            [
              { key: "open", label: "مفتوح", accent: "text-etaam-danger bg-etaam-danger-light border-etaam-danger/25" },
              { key: "reviewed", label: "قيد المراجعة", accent: "text-etaam-amber bg-etaam-amber-light border-etaam-amber/25" },
              { key: "resolved", label: "تم الحل", accent: "text-etaam-primary bg-etaam-light border-etaam-primary/25" },
              { key: "dismissed", label: "مرفوض", accent: "text-etaam-ink-muted bg-etaam-soft border-etaam-border" },
            ] as { key: ReportStatus; label: string; accent: string }[]
          ).map((col) => {
            const colItems = filteredReports.filter((r) => r.status === col.key);
            const isOver = dropColumn === col.key;
            return (
              <div
                key={col.key}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDropColumn(col.key);
                }}
                onDragLeave={() => {
                  setDropColumn((prev) => (prev === col.key ? null : prev));
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setDropColumn(null);
                  const id = e.dataTransfer.getData("text/plain") || draggedId;
                  setDraggedId(null);
                  if (!id) return;
                  const target = initialReports.find((r) => r.id === id);
                  if (!target || target.status === col.key) return;
                  void resolveReport(id, col.key, false);
                }}
                className={`etaam-console-panel p-3.5 min-h-[240px] transition-all duration-200 ${
                  isOver
                    ? "ring-2 ring-etaam-primary/60 border-etaam-primary bg-etaam-light/25"
                    : ""
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-3 px-1">
                  <span className={`inline-flex items-center text-xs font-extrabold px-2.5 py-1 rounded-full border ${col.accent}`}>
                    {col.label}
                  </span>
                  <span className="text-xs font-extrabold text-etaam-ink-muted tabular-nums">
                    {colItems.length}
                  </span>
                </div>

                <div className="space-y-2.5">
                  {colItems.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-etaam-border/80 py-8 px-3 text-center text-[11px] text-etaam-ink-muted">
                      اسحب بلاغاً وأفلته هنا
                    </div>
                  ) : (
                    colItems.map((rep) => (
                      <div
                        key={rep.id}
                        draggable={!busy}
                        onDragStart={(e) => {
                          setDraggedId(rep.id);
                          e.dataTransfer.setData("text/plain", rep.id);
                          e.dataTransfer.effectAllowed = "move";
                        }}
                        onDragEnd={() => {
                          setDraggedId(null);
                          setDropColumn(null);
                        }}
                        className={`rounded-2xl bg-etaam-canvas/70 border border-etaam-border p-3.5 cursor-grab active:cursor-grabbing hover:border-etaam-primary/40 hover:shadow-sm transition-all space-y-2.5 ${
                          draggedId === rep.id ? "opacity-50 scale-[0.98]" : ""
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-bold text-xs text-etaam-ink">
                            {REPORT_REASON_LABELS_AR[rep.reason]}
                          </p>
                          {col.key === "resolved" ? (
                            <span className="etaam-stamp text-etaam-primary text-[9.5px] py-0.5 px-2 shrink-0">
                              تم الحل
                            </span>
                          ) : col.key === "dismissed" ? (
                            <span className="etaam-stamp text-etaam-ink-muted text-[9.5px] py-0.5 px-2 shrink-0">
                              مرفوض
                            </span>
                          ) : null}
                        </div>

                        <p className="font-mono text-[10.5px] text-etaam-ink-muted truncate">
                          {rep.foodItemId}
                        </p>
                        {rep.notes ? (
                          <p className="text-[11px] text-etaam-ink-muted line-clamp-2 leading-relaxed">
                            {rep.notes}
                          </p>
                        ) : null}

                        <div className="flex items-center gap-1.5 pt-2 border-t border-etaam-border/60">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => resolveReport(rep.id, "resolved", true)}
                            className="flex-1 text-[10.5px] font-bold text-etaam-danger bg-etaam-danger-light px-2 py-1 rounded-lg hover:opacity-90 transition"
                          >
                            إخفاء وإغلاق
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setEditingReport(rep);
                              setEditNotes(rep.notes);
                              setEditStatus(rep.status);
                            }}
                            className="p-1.5 rounded-lg text-etaam-ink-muted hover:text-etaam-primary hover:bg-etaam-light transition"
                            title="تعديل"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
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
              {filteredReports.map((rep) => (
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
                    <SearchableSelect
                      size="sm"
                      disabled={busy}
                      value={rep.status}
                      onChange={(val) =>
                        resolveReport(rep.id, val as ReportStatus, false)
                      }
                      options={[
                        { value: "open", label: "مفتوح" },
                        { value: "reviewed", label: "قيد المراجعة" },
                        { value: "resolved", label: "تم الحل" },
                        { value: "dismissed", label: "مرفوض" },
                      ]}
                      className="w-36"
                      ariaLabel="حالة البلاغ"
                    />
                  </td>
                  <td className="py-3.5 px-5">
                    <div className="flex flex-wrap items-center gap-1.5">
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
                        onClick={() => {
                          setEditingReport(rep);
                          setEditNotes(rep.notes);
                          setEditStatus(rep.status);
                        }}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-etaam-ink bg-etaam-soft hover:bg-etaam-primary/10 hover:text-etaam-primary px-2.5 py-1.5 rounded-lg transition"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>تعديل</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDeleteReport(rep)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-etaam-danger hover:bg-etaam-danger-light px-2 py-1.5 rounded-lg transition"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>حذف</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editingReport ? (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => !busy && setEditingReport(null)}
        >
          <form
            onSubmit={handleSaveEdit}
            onClick={(e) => e.stopPropagation()}
            className="etaam-card w-full max-w-lg p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base text-etaam-ink">تعديل البلاغ</h3>
              <button
                type="button"
                disabled={busy}
                onClick={() => setEditingReport(null)}
                className="p-1.5 rounded-lg text-etaam-ink-muted hover:bg-etaam-soft"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">حالة البلاغ</label>
              <SearchableSelect
                value={editStatus}
                onChange={(val) => setEditStatus(val as ReportStatus)}
                options={[
                  { value: "open", label: "مفتوح" },
                  { value: "reviewed", label: "قيد المراجعة" },
                  { value: "resolved", label: "تم الحل" },
                  { value: "dismissed", label: "مرفوض" },
                ]}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">الملاحظات</label>
              <textarea
                rows={3}
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                className="etaam-input"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setEditingReport(null)}
                className="etaam-btn-secondary"
              >
                إلغاء
              </button>
              <button type="submit" disabled={busy} className="etaam-btn-primary">
                حفظ التعديلات
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
