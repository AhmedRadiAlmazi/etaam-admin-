"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Snowflake, Clock, Plus, CheckCircle2, ShieldAlert, X } from "lucide-react";
import type { FoodCategoryRecord } from "@/types";
import { adminFetch } from "@/lib/utils/admin-fetch";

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
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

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
          <button
            type="button"
            onClick={() => setShowCreateForm(true)}
            className="etaam-btn-primary shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>إنشاء تصنيف جديد</span>
          </button>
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

      {initialCategories.length === 0 ? (
        <div className="etaam-card p-10 text-center text-sm text-etaam-ink-muted">
          لا توجد تصنيفات في Firestore بعد.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {initialCategories.map((cat) => (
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
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
