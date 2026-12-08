"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Snowflake,
  Clock,
  Plus,
  CheckCircle2,
  ShieldAlert,
  X,
  Pencil,
  Trash2,
  Power,
  Search,
  Download,
} from "lucide-react";
import type { FoodCategoryRecord } from "@/types";
import { adminFetch } from "@/lib/utils/admin-fetch";
import { exportRowsToCsv } from "@/lib/utils/csv-export";
import { SearchableSelect } from "./SearchableSelect";

export function CategoriesManager({
  initialCategories,
}: {
  initialCategories: FoodCategoryRecord[];
}) {
  const router = useRouter();
  const [nameAr, setNameAr] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [expiryHours, setExpiryHours] = useState("6");
  const [requiresCooling, setRequiresCooling] = useState(false);
  const [safetyGuidelinesAr, setSafetyGuidelinesAr] = useState("");
  const [busy, setBusy] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingCategory, setEditingCategory] =
    useState<FoodCategoryRecord | null>(null);
  const [editNameAr, setEditNameAr] = useState("");
  const [editNameEn, setEditNameEn] = useState("");
  const [editExpiryHours, setEditExpiryHours] = useState("6");
  const [editRequiresCooling, setEditRequiresCooling] = useState(false);
  const [editSafetyGuidelinesAr, setEditSafetyGuidelinesAr] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [coolingFilter, setCoolingFilter] = useState<"all" | "cooled" | "standard">("all");

  const filteredCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return initialCategories.filter((cat) => {
      if (statusFilter === "active" && !cat.isActive) return false;
      if (statusFilter === "inactive" && cat.isActive) return false;
      if (coolingFilter === "cooled" && !cat.requiresCooling) return false;
      if (coolingFilter === "standard" && cat.requiresCooling) return false;
      if (!q) return true;
      return (
        cat.nameAr.toLowerCase().includes(q) ||
        cat.nameEn.toLowerCase().includes(q) ||
        cat.safetyGuidelinesAr.toLowerCase().includes(q)
      );
    });
  }, [initialCategories, searchQuery, statusFilter, coolingFilter]);

  function handleExportCsv() {
    exportRowsToCsv(
      "etaam-categories",
      [
        { header: "المعرف", value: (c) => c.id },
        { header: "الاسم بالعربية", value: (c) => c.nameAr },
        { header: "الاسم بالإنجليزية", value: (c) => c.nameEn },
        {
          header: "مدة الصلاحية (ساعة)",
          value: (c) => Math.round(c.defaultExpiryMinutes / 60),
        },
        {
          header: "يتطلب تبريد",
          value: (c) => (c.requiresCooling ? "نعم" : "لا"),
        },
        { header: "الحالة", value: (c) => (c.isActive ? "مفعّل" : "معطّل") },
        { header: "إرشادات السلامة", value: (c) => c.safetyGuidelinesAr },
      ],
      filteredCategories
    );
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setBusy(true);
    try {
      await adminFetch("/api/categories", {
        method: "POST",
        body: JSON.stringify({
          nameAr,
          nameEn,
          defaultExpiryMinutes: Math.round(Number(expiryHours) * 60),
          requiresCooling,
          safetyGuidelinesAr,
        }),
      });
      setNameAr("");
      setNameEn("");
      setSafetyGuidelinesAr("");
      setFeedback("تمت إضافة التصنيف بنجاح في Firestore.");
      setShowCreateForm(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر إضافة التصنيف");
    } finally {
      setBusy(false);
    }
  }

  async function handlePatch(id: string, patch: Record<string, unknown>) {
    setError(null);
    setFeedback(null);
    setBusy(true);
    try {
      await adminFetch("/api/categories", {
        method: "PATCH",
        body: JSON.stringify({ id, ...patch }),
      });
      setFeedback("تم تحديث ضوابط التصنيف بنجاح.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر التحديث");
    } finally {
      setBusy(false);
    }
  }

  function openEditModal(cat: FoodCategoryRecord) {
    setError(null);
    setFeedback(null);
    setEditingCategory(cat);
    setEditNameAr(cat.nameAr);
    setEditNameEn(cat.nameEn || "");
    setEditExpiryHours(String(Math.max(1, Math.round(cat.defaultExpiryMinutes / 60))));
    setEditRequiresCooling(cat.requiresCooling);
    setEditSafetyGuidelinesAr(cat.safetyGuidelinesAr || "");
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingCategory) return;
    setError(null);
    setFeedback(null);
    setBusy(true);
    try {
      await adminFetch("/api/categories", {
        method: "PATCH",
        body: JSON.stringify({
          id: editingCategory.id,
          nameAr: editNameAr,
          nameEn: editNameEn,
          defaultExpiryMinutes: Math.round(Number(editExpiryHours) * 60),
          requiresCooling: editRequiresCooling,
          safetyGuidelinesAr: editSafetyGuidelinesAr,
        }),
      });
      setEditingCategory(null);
      setFeedback("تم تعديل التصنيف بنجاح.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر تعديل التصنيف");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(cat: FoodCategoryRecord) {
    if (
      !window.confirm(
        `هل أنت متأكد من حذف التصنيف "${cat.nameAr}" نهائياً؟`
      )
    ) {
      return;
    }
    setError(null);
    setFeedback(null);
    setBusy(true);
    try {
      await adminFetch(`/api/categories?id=${encodeURIComponent(cat.id)}`, {
        method: "DELETE",
      });
      setFeedback(`تم حذف التصنيف "${cat.nameAr}" بنجاح.`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر حذف التصنيف");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-7">
      {error ? (
        <div className="rounded-xl bg-etaam-danger-light border border-etaam-danger/20 px-4 py-3 text-sm text-etaam-danger">
          {error}
        </div>
      ) : null}
      {feedback ? (
        <div className="rounded-xl bg-etaam-light border border-etaam-primary/20 px-4 py-3 text-sm text-etaam-dark flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-etaam-primary shrink-0" />
          <span>{feedback}</span>
        </div>
      ) : null}

      {!showCreateForm ? (
        <div className="etaam-card p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="font-bold text-base text-etaam-ink">
              تصنيفات الطعام ({initialCategories.length})
            </h2>
            <p className="text-xs text-etaam-ink-muted mt-0.5">
              تُطبق شروط التبريد ومدة الصلاحية تلقائياً داخل التطبيق وقواعد أمان Firestore
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredCategories.length === 0}
              className="etaam-btn-secondary"
            >
              <Download className="h-4 w-4" />
              <span>تصدير CSV ({filteredCategories.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setShowCreateForm(true)}
              className="etaam-btn-primary"
            >
              <Plus className="h-4 w-4" />
              <span>إنشاء تصنيف جديد</span>
            </button>
          </div>
        </div>
      ) : (
      <form
        onSubmit={handleAdd}
        className="etaam-card p-6 grid grid-cols-1 md:grid-cols-2 gap-4"
      >
        <div className="md:col-span-2 flex items-start justify-between gap-3">
          <div>
            <h2 className="font-bold text-lg text-etaam-ink">
              إضافة تصنيف طعام جديد
            </h2>
            <p className="text-xs text-etaam-ink-muted mt-0.5">
              تُطبق شروط التبريد ومدة الصلاحية تلقائياً داخل التطبيق وقواعد أمان Firestore
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCreateForm(false)}
            className="etaam-btn-secondary shrink-0 px-3 py-1.5 text-xs"
          >
            <X className="h-4 w-4" />
            <span>إلغاء</span>
          </button>
        </div>

        <div>
          <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
            اسم التصنيف بالعربية *
          </label>
          <input
            required
            value={nameAr}
            onChange={(e) => setNameAr(e.target.value)}
            placeholder="مثال: التمور والمكسرات"
            className="etaam-input"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
            الاسم بالإنجليزية
          </label>
          <input
            value={nameEn}
            onChange={(e) => setNameEn(e.target.value)}
            placeholder="Dates & Nuts"
            className="etaam-input"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
            مدة الصلاحية الافتراضية (بالساعات) *
          </label>
          <input
            required
            type="number"
            min="1"
            value={expiryHours}
            onChange={(e) => setExpiryHours(e.target.value)}
            className="etaam-input tabular-nums"
          />
        </div>

        <div className="flex items-end pb-2">
          <label className="inline-flex items-center gap-2.5 text-sm font-medium text-etaam-ink cursor-pointer">
            <input
              type="checkbox"
              checked={requiresCooling}
              onChange={(e) => setRequiresCooling(e.target.checked)}
              className="h-4 w-4 rounded border-etaam-border text-etaam-cooling"
            />
            <Snowflake className="h-4 w-4 text-etaam-cooling" />
            <span>يتطلب حاوية مبردة حصراً</span>
          </label>
        </div>

        <div className="md:col-span-2">
          <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
            إرشادات السلامة الغذائية للمتبرعين
          </label>
          <textarea
            rows={2}
            value={safetyGuidelinesAr}
            onChange={(e) => setSafetyGuidelinesAr(e.target.value)}
            placeholder="اكتب تعليمات التغليف والحفظ المناسبة لهذا التصنيف..."
            className="etaam-input"
          />
        </div>

        <div className="md:col-span-2 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setShowCreateForm(false)}
            className="etaam-btn-secondary"
          >
            إلغاء
          </button>
          <button type="submit" disabled={busy} className="etaam-btn-primary">
            <Plus className="h-4 w-4" />
            <span>{busy ? "جاري الحفظ..." : "إضافة التصنيف"}</span>
          </button>
        </div>
      </form>
      )}

      {/* Filter Bar */}
      <div className="etaam-card p-4 grid grid-cols-1 sm:grid-cols-12 gap-3">
        <div className="sm:col-span-6 relative">
          <Search className="h-4 w-4 text-etaam-ink-muted absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="بحث باسم التصنيف أو إرشادات السلامة..."
            className="etaam-input pr-10"
          />
        </div>
        <div className="sm:col-span-3">
          <SearchableSelect
            value={statusFilter}
            onChange={(val) =>
              setStatusFilter(val as "all" | "active" | "inactive")
            }
            options={[
              { value: "all", label: "كل الحالات" },
              { value: "active", label: "مفعّل فقط" },
              { value: "inactive", label: "معطّل فقط" },
            ]}
            ariaLabel="تصفية بحالة التصنيف"
          />
        </div>
        <div className="sm:col-span-3">
          <SearchableSelect
            value={coolingFilter}
            onChange={(val) =>
              setCoolingFilter(val as "all" | "cooled" | "standard")
            }
            options={[
              { value: "all", label: "كل شروط التبريد" },
              { value: "cooled", label: "يتطلب تبريد" },
              { value: "standard", label: "لا يتطلب تبريد" },
            ]}
            ariaLabel="تصفية بشرط التبريد"
          />
        </div>
      </div>

      {filteredCategories.length === 0 ? (
        <div className="etaam-card p-10 text-center text-sm text-etaam-ink-muted">
          {initialCategories.length === 0
            ? "لا توجد تصنيفات في Firestore بعد."
            : "لا توجد تصنيفات مطابقة للفلاتر المحددة."}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredCategories.map((cat) => (
            <div
              key={cat.id}
              className="etaam-card p-5 flex flex-col justify-between gap-4 hover:border-etaam-primary/30 transition-colors"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-base text-etaam-ink">
                      {cat.nameAr}
                    </h3>
                    <p className="text-xs text-etaam-ink-muted mt-0.5 flex items-center gap-1.5 tabular-nums">
                      <Clock className="h-3.5 w-3.5" />
                      <span>
                        صلاحية افتراضية: {Math.round(cat.defaultExpiryMinutes / 60)} ساعة
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5 justify-end">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        handlePatch(cat.id, { requiresCooling: !cat.requiresCooling })
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold transition-all active:scale-95 ${
                        cat.requiresCooling
                          ? "bg-etaam-cooling-light text-etaam-cooling"
                          : "bg-etaam-soft text-etaam-ink-muted"
                      }`}
                    >
                      {cat.requiresCooling ? (
                        <>
                          <Snowflake className="h-3 w-3" />
                          <span>يتطلب تبريد</span>
                        </>
                      ) : (
                        <span>لا يتطلب تبريد</span>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        handlePatch(cat.id, { isActive: !cat.isActive })
                      }
                      className={`px-2.5 py-1 rounded-full text-xs font-semibold transition-all active:scale-95 ${
                        cat.isActive
                          ? "bg-etaam-light text-etaam-primary"
                          : "bg-etaam-danger-light text-etaam-danger"
                      }`}
                    >
                      {cat.isActive ? "مفعّل" : "معطّل"}
                    </button>
                  </div>
                </div>

                {cat.safetyGuidelinesAr ? (
                  <p className="text-xs text-etaam-ink-muted mt-3.5 p-3 rounded-xl bg-etaam-canvas/70 border border-etaam-border/60 leading-relaxed flex items-start gap-2">
                    <ShieldAlert className="h-4 w-4 text-etaam-primary shrink-0 mt-0.5" />
                    <span>{cat.safetyGuidelinesAr}</span>
                  </p>
                ) : null}
              </div>

              <div className="pt-3 border-t border-etaam-border/60 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    handlePatch(cat.id, { isActive: !cat.isActive })
                  }
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all active:scale-95 ${
                    cat.isActive
                      ? "bg-amber-500/10 text-amber-700 hover:bg-amber-500/20 dark:text-amber-300"
                      : "bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                  }`}
                >
                  <Power className="h-3.5 w-3.5" />
                  <span>{cat.isActive ? "إيقاف" : "تفعيل"}</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => openEditModal(cat)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-etaam-soft text-etaam-ink hover:bg-etaam-primary/10 hover:text-etaam-primary transition-all active:scale-95"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>تعديل</span>
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDelete(cat)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-etaam-danger-light/70 text-etaam-danger hover:bg-etaam-danger-light transition-all active:scale-95"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>حذف</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {editingCategory ? (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => !busy && setEditingCategory(null)}
        >
          <form
            onSubmit={handleSaveEdit}
            onClick={(e) => e.stopPropagation()}
            className="etaam-card w-full max-w-xl p-6 grid grid-cols-1 md:grid-cols-2 gap-4 shadow-2xl"
          >
            <div className="md:col-span-2 flex items-start justify-between gap-3">
              <div>
                <h2 className="font-bold text-lg text-etaam-ink">
                  تعديل التصنيف: {editingCategory.nameAr}
                </h2>
                <p className="text-xs text-etaam-ink-muted mt-0.5">
                  عدّل بيانات التصنيف أو مدة الصلاحية وإرشادات السلامة
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => setEditingCategory(null)}
                className="etaam-btn-secondary shrink-0 px-3 py-1.5 text-xs"
              >
                <X className="h-4 w-4" />
                <span>إغلاق</span>
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
                اسم التصنيف بالعربية *
              </label>
              <input
                required
                value={editNameAr}
                onChange={(e) => setEditNameAr(e.target.value)}
                className="etaam-input"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
                الاسم بالإنجليزية
              </label>
              <input
                value={editNameEn}
                onChange={(e) => setEditNameEn(e.target.value)}
                className="etaam-input"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
                مدة الصلاحية الافتراضية (بالساعات) *
              </label>
              <input
                required
                type="number"
                min="1"
                value={editExpiryHours}
                onChange={(e) => setEditExpiryHours(e.target.value)}
                className="etaam-input tabular-nums"
              />
            </div>

            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2.5 text-sm font-medium text-etaam-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={editRequiresCooling}
                  onChange={(e) => setEditRequiresCooling(e.target.checked)}
                  className="h-4 w-4 rounded border-etaam-border text-etaam-cooling"
                />
                <Snowflake className="h-4 w-4 text-etaam-cooling" />
                <span>يتطلب حاوية مبردة حصراً</span>
              </label>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
                إرشادات السلامة الغذائية للمتبرعين
              </label>
              <textarea
                rows={3}
                value={editSafetyGuidelinesAr}
                onChange={(e) => setEditSafetyGuidelinesAr(e.target.value)}
                className="etaam-input"
              />
            </div>

            <div className="md:col-span-2 flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setEditingCategory(null)}
                className="etaam-btn-secondary"
              >
                إلغاء
              </button>
              <button type="submit" disabled={busy} className="etaam-btn-primary">
                <span>{busy ? "جاري الحفظ..." : "حفظ التعديلات"}</span>
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
