"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Clock,
  RefreshCw,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  SlidersHorizontal,
  History,
  RotateCcw,
  AlertTriangle,
  Sparkles,
  Timer,
  Save,
  X,
} from "lucide-react";
import { useAdminFeedback } from "@/components/AdminFeedbackProvider";
import { adminFetch } from "@/lib/utils/admin-fetch";
import {
  combineHoursMinutes,
  formatDurationAr,
  formatRemainingTimeAr,
  splitHoursMinutes,
} from "@/lib/utils/expiration-policy";
import {
  FOOD_STATUS_LABELS_AR,
  type AuditLogRecord,
  type BackgroundJobRecord,
  type ExpiryPolicySource,
  type FoodCategoryRecord,
  type FoodItemRecord,
} from "@/types";

interface ExpirationManagerProps {
  initialCategories: FoodCategoryRecord[];
  initialFoodItems: FoodItemRecord[];
  initialSystemDefaultMinutes: number;
  initialJobs: BackgroundJobRecord[];
  initialAuditLogs: AuditLogRecord[];
  adminRole: string;
}

type ActiveTab = "policies" | "listings" | "jobs" | "history";
type ListingFilter = "all" | "active" | "expiring_soon" | "expired";

const SOURCE_LABELS_AR: Record<ExpiryPolicySource, { label: string; badge: string }> = {
  custom: {
    label: "مخصص للمنشور",
    badge: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border-indigo-500/25",
  },
  category: {
    label: "سياسة التصنيف",
    badge: "bg-etaam-light text-etaam-primary border-etaam-primary/20",
  },
  system_default: {
    label: "افتراضي النظام",
    badge: "bg-etaam-amber-light text-etaam-amber border-etaam-amber/25",
  },
};

function formatDateTimeAr(iso: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "—";
  return d.toLocaleString("ar-SA", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function summarizeAuditValues(val?: Record<string, unknown> | null): string {
  if (!val || Object.keys(val).length === 0) return "—";
  const parts: string[] = [];
  if (typeof val.defaultFoodExpiryMinutes === "number") {
    parts.push(`افتراضي النظام: ${formatDurationAr(val.defaultFoodExpiryMinutes)}`);
  }
  if (typeof val.defaultExpiryMinutes === "number") {
    parts.push(`المدة: ${formatDurationAr(val.defaultExpiryMinutes)}`);
  }
  if (typeof val.expiryPolicyEnabled === "boolean") {
    parts.push(val.expiryPolicyEnabled ? "السياسة مفعّلة" : "السياسة معطّلة");
  }
  if ("customExpiryMinutes" in val) {
    parts.push(
      typeof val.customExpiryMinutes === "number"
        ? `مخصص: ${formatDurationAr(val.customExpiryMinutes)}`
        : "بدون تخصيص"
    );
  }
  if (typeof val.expiresAt === "string" && val.expiresAt) {
    parts.push(`ينتهي: ${formatDateTimeAr(val.expiresAt)}`);
  }
  if (parts.length > 0) return parts.join(" • ");
  return JSON.stringify(val);
}

export function ExpirationManager({
  initialCategories,
  initialFoodItems,
  initialSystemDefaultMinutes,
  initialJobs,
  initialAuditLogs,
  adminRole,
}: ExpirationManagerProps) {
  const router = useRouter();
  const { toast } = useAdminFeedback();
  const notify = (msg: string, tone: "success" | "error" | "info" = "info") => {
    toast[tone](msg);
  };
  const isSuperAdmin = adminRole === "super_admin";

  const [activeTab, setActiveTab] = useState<ActiveTab>("policies");
  const [listingFilter, setListingFilter] = useState<ListingFilter>("active");
  const [now, setNow] = useState<Date>(() => new Date());

  const [categories, setCategories] = useState<FoodCategoryRecord[]>(initialCategories);
  const [foodItems, setFoodItems] = useState<FoodItemRecord[]>(initialFoodItems);
  const [jobs, setJobs] = useState<BackgroundJobRecord[]>(initialJobs);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>(initialAuditLogs);

  const [systemDefaultMinutes, setSystemDefaultMinutes] = useState<number>(
    initialSystemDefaultMinutes
  );
  const sysSplit = splitHoursMinutes(systemDefaultMinutes);
  const [sysHours, setSysHours] = useState<number>(sysSplit.hours);
  const [sysMins, setSysMins] = useState<number>(sysSplit.minutes);
  const [savingSystemDefault, setSavingSystemDefault] = useState(false);

  // Per-category draft state for hours/minutes/enabled
  const [categoryDrafts, setCategoryDrafts] = useState<
    Record<string, { hours: number; minutes: number; enabled: boolean }>
  >(() => {
    const map: Record<string, { hours: number; minutes: number; enabled: boolean }> = {};
    for (const c of initialCategories) {
      const s = splitHoursMinutes(c.defaultExpiryMinutes);
      map[c.id] = {
        hours: s.hours,
        minutes: s.minutes,
        enabled: c.expiryPolicyEnabled !== false,
      };
    }
    return map;
  });

  const [savingCatId, setSavingCatId] = useState<string | null>(null);
  const [runningSweep, setRunningSweep] = useState(false);
  const [retryingJobId, setRetryingJobId] = useState<string | null>(null);

  // Custom listing expiration modal state
  const [editingItem, setEditingItem] = useState<FoodItemRecord | null>(null);
  const [customHours, setCustomHours] = useState<number>(4);
  const [customMins, setCustomMins] = useState<number>(0);
  const [reactivateIfFuture, setReactivateIfFuture] = useState<boolean>(false);
  const [savingListing, setSavingListing] = useState(false);

  // Live 30-second tick so remaining countdowns stay fresh without reloading
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const refreshData = async () => {
    try {
      const data = await adminFetch<{
        categories: FoodCategoryRecord[];
        foodItems: FoodItemRecord[];
        defaultFoodExpiryMinutes: number;
        jobs: BackgroundJobRecord[];
        auditLogs: AuditLogRecord[];
      }>("/api/expiration");

      setCategories(data.categories);
      setFoodItems(data.foodItems);
      setSystemDefaultMinutes(data.defaultFoodExpiryMinutes);
      const sp = splitHoursMinutes(data.defaultFoodExpiryMinutes);
      setSysHours(sp.hours);
      setSysMins(sp.minutes);
      setJobs(data.jobs);
      setAuditLogs(data.auditLogs);

      const nextDrafts: Record<string, { hours: number; minutes: number; enabled: boolean }> = {};
      for (const c of data.categories) {
        const cs = splitHoursMinutes(c.defaultExpiryMinutes);
        nextDrafts[c.id] = {
          hours: cs.hours,
          minutes: cs.minutes,
          enabled: c.expiryPolicyEnabled !== false,
        };
      }
      setCategoryDrafts(nextDrafts);
      router.refresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : "تعذر تحديث البيانات", "error");
    }
  };

  const stats = useMemo(() => {
    let activeCount = 0;
    let expiringSoonCount = 0;
    let expiredCount = 0;

    for (const item of foodItems) {
      const rem = formatRemainingTimeAr(item.expiresAt, now);
      if (item.status === "expired" || (item.status === "available" && rem.isExpired)) {
        expiredCount += 1;
      } else if (item.status === "available" || item.status === "pending_deposit") {
        activeCount += 1;
        if (rem.isExpiringSoon) expiringSoonCount += 1;
      }
    }

    const failedJobsCount = jobs.filter((j) => j.status === "failed").length;
    return { activeCount, expiringSoonCount, expiredCount, failedJobsCount };
  }, [foodItems, jobs, now]);

  const filteredListings = useMemo(() => {
    return foodItems.filter((item) => {
      const rem = formatRemainingTimeAr(item.expiresAt, now);
      const effectivelyExpired =
        item.status === "expired" || (item.status === "available" && rem.isExpired);

      if (listingFilter === "expired") return effectivelyExpired;
      if (listingFilter === "active") {
        return (
          (item.status === "available" || item.status === "pending_deposit") &&
          !effectivelyExpired
        );
      }
      if (listingFilter === "expiring_soon") {
        return (
          (item.status === "available" || item.status === "pending_deposit") &&
          !effectivelyExpired &&
          rem.isExpiringSoon
        );
      }
      return true;
    });
  }, [foodItems, listingFilter, now]);

  const handleSaveSystemDefault = async () => {
    const total = combineHoursMinutes(sysHours, sysMins);
    if (total < 15) {
      notify("الحد الأدنى للمدة الافتراضية هو 15 دقيقة.", "error");
      return;
    }
    setSavingSystemDefault(true);
    try {
      await adminFetch("/api/expiration/policies", {
        method: "PATCH",
        body: JSON.stringify({
          scope: "system",
          defaultFoodExpiryMinutes: total,
        }),
      });
      notify("تم تحديث المدة الافتراضية للنظام وتسجيلها في سجل التدقيق.", "success");
      await refreshData();
    } catch (err) {
      notify(err instanceof Error ? err.message : "تعذر حفظ الإعداد", "error");
    } finally {
      setSavingSystemDefault(false);
    }
  };

  const handleSaveCategoryPolicy = async (cat: FoodCategoryRecord) => {
    const draft = categoryDrafts[cat.id];
    if (!draft) return;
    const total = combineHoursMinutes(draft.hours, draft.minutes);
    if (total < 15) {
      notify("مدة الصلاحية يجب أن تكون 15 دقيقة على الأقل.", "error");
      return;
    }
    setSavingCatId(cat.id);
    try {
      await adminFetch("/api/expiration/policies", {
        method: "PATCH",
        body: JSON.stringify({
          scope: "category",
          categoryId: cat.id,
          defaultExpiryMinutes: total,
          expiryPolicyEnabled: draft.enabled,
        }),
      });
      notify(`تم حفظ سياسة صلاحية تصنيف «${cat.nameAr}».`, "success");
      await refreshData();
    } catch (err) {
      notify(err instanceof Error ? err.message : "تعذر حفظ سياسة التصنيف", "error");
    } finally {
      setSavingCatId(null);
    }
  };

  const openListingModal = (item: FoodItemRecord) => {
    const baseMins = item.customExpiryMinutes ?? item.appliedExpiryMinutes ?? systemDefaultMinutes;
    const sp = splitHoursMinutes(baseMins);
    setEditingItem(item);
    setCustomHours(sp.hours);
    setCustomMins(sp.minutes);
    setReactivateIfFuture(false);
  };

  const handleSaveCustomListing = async (clearCustom = false) => {
    if (!editingItem) return;
    const total = combineHoursMinutes(customHours, customMins);
    if (!clearCustom && total < 15) {
      notify("المدة المخصصة يجب أن تكون 15 دقيقة على الأقل.", "error");
      return;
    }

    setSavingListing(true);
    try {
      await adminFetch("/api/expiration/listings", {
        method: "PATCH",
        body: JSON.stringify({
          foodItemId: editingItem.id,
          customExpiryMinutes: clearCustom ? null : total,
          reactivateIfFuture,
        }),
      });
      notify(
        clearCustom
          ? "تم إلغاء التخصيص وإعادة تطبيق سياسة التصنيف."
          : "تم تحديث مدة الصلاحية المخصصة للوجبة بنجاح.",
        "success"
      );
      setEditingItem(null);
      await refreshData();
    } catch (err) {
      notify(err instanceof Error ? err.message : "تعذر تحديث صلاحية المنشور", "error");
    } finally {
      setSavingListing(false);
    }
  };

  const handleRunSweep = async () => {
    setRunningSweep(true);
    try {
      const res = await adminFetch<{
        result: { totalExpired: number; retriedSucceeded: number; retriedJobs: number };
      }>("/api/expiration/jobs", {
        method: "POST",
        body: JSON.stringify({ action: "sweep" }),
      });
      notify(
        `اكتمل الفحص: انتهت صلاحية ${res.result.totalExpired} وجبة، ونجحت إعادة محاولة ${res.result.retriedSucceeded}/${res.result.retriedJobs} مهام.`,
        "success"
      );
      await refreshData();
    } catch (err) {
      notify(err instanceof Error ? err.message : "تعذر تشغيل الفحص", "error");
    } finally {
      setRunningSweep(false);
    }
  };

  const handleRetryJob = async (jobId: string) => {
    setRetryingJobId(jobId);
    try {
      const res = await adminFetch<{ succeeded: boolean }>("/api/expiration/jobs", {
        method: "POST",
        body: JSON.stringify({ action: "retry", jobId }),
      });
      notify(
        res.succeeded
          ? "تمت إعادة تنفيذ المهمة بنجاح."
          : "فشلت إعادة المحاولة — راجع تفاصيل الخطأ.",
        res.succeeded ? "success" : "error"
      );
      await refreshData();
    } catch (err) {
      notify(err instanceof Error ? err.message : "تعذر إعادة المحاولة", "error");
    } finally {
      setRetryingJobId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="etaam-card kpi-peach p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-etaam-ink-muted">وجبات نشطة حالياً</p>
              <p className="font-display text-3xl font-black text-etaam-ink tabular-nums mt-1.5">
                {stats.activeCount}
              </p>
            </div>
            <div className="h-11 w-11 rounded-2xl bg-orange-500/15 text-etaam-primary flex items-center justify-center">
              <Timer className="h-5 w-5" />
            </div>
          </div>
          <p className="text-xs text-etaam-ink-muted mt-2">
            تخضع لفحص الصلاحية اللحظي حسب وقت النشر
          </p>
        </div>

        <div className="etaam-card kpi-gold p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-etaam-ink-muted">تنتهي خلال ساعة</p>
              <p className="font-display text-3xl font-black text-etaam-amber tabular-nums mt-1.5">
                {stats.expiringSoonCount}
              </p>
            </div>
            <div className="h-11 w-11 rounded-2xl bg-amber-500/15 text-etaam-amber flex items-center justify-center">
              <Clock className="h-5 w-5" />
            </div>
          </div>
          <p className="text-xs text-etaam-ink-muted mt-2">
            ستتحول تلقائياً إلى منتهية الصلاحية عند انتهاء وقتها
          </p>
        </div>

        <div className="etaam-card kpi-indigo p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-etaam-ink-muted">وجبات منتهية الصلاحية</p>
              <p className="font-display text-3xl font-black text-etaam-ink tabular-nums mt-1.5">
                {stats.expiredCount}
              </p>
            </div>
            <div className="h-11 w-11 rounded-2xl bg-indigo-500/15 text-etaam-indigo flex items-center justify-center">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          </div>
          <p className="text-xs text-etaam-ink-muted mt-2">
            محجوبة تلقائياً من نتائج البحث والتوفر
          </p>
        </div>

        <div className="etaam-card kpi-sky p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-etaam-ink-muted">مهام خلفية فاشلة</p>
              <p
                className={`font-display text-3xl font-black tabular-nums mt-1.5 ${
                  stats.failedJobsCount > 0 ? "text-etaam-danger" : "text-etaam-ink"
                }`}
              >
                {stats.failedJobsCount}
              </p>
            </div>
            <div className="h-11 w-11 rounded-2xl bg-sky-500/15 text-etaam-cooling flex items-center justify-center">
              <ShieldAlert className="h-5 w-5" />
            </div>
          </div>
          <button
            type="button"
            onClick={handleRunSweep}
            disabled={runningSweep}
            className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-etaam-primary hover:underline disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${runningSweep ? "animate-spin" : ""}`} />
            <span>{runningSweep ? "جارٍ الفحص..." : "تشغيل فحص الصلاحية وإعادة المحاولة الآن"}</span>
          </button>
        </div>
      </section>

      {/* Priority Rule Banner + System Default Setting */}
      <section className="etaam-card p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-extrabold text-etaam-ink">
            <Sparkles className="h-4 w-4 text-etaam-primary" />
            <span>أولوية احتساب الصلاحية (من وقت النشر/الإيداع الفعلي)</span>
          </div>
          <p className="text-xs text-etaam-ink-muted leading-relaxed">
            <strong>1)</strong> المدة المخصصة للمنشور إن وُجدت ←{" "}
            <strong>2)</strong> سياسة التصنيف إن كانت مفعّلة ←{" "}
            <strong>3)</strong> المدة الافتراضية للنظام (حالياً{" "}
            <strong className="text-etaam-ink">{formatDurationAr(systemDefaultMinutes)}</strong>).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-1.5 bg-etaam-canvas border border-etaam-border rounded-xl px-3 py-1.5">
            <span className="text-xs font-bold text-etaam-ink-muted">افتراضي النظام:</span>
            <input
              type="number"
              min={0}
              max={168}
              value={sysHours}
              disabled={!isSuperAdmin}
              onChange={(e) => setSysHours(Math.max(0, Number(e.target.value) || 0))}
              className="w-14 bg-transparent text-center text-sm font-bold text-etaam-ink outline-none"
              aria-label="ساعات افتراضي النظام"
            />
            <span className="text-xs text-etaam-ink-muted">س</span>
            <input
              type="number"
              min={0}
              max={59}
              value={sysMins}
              disabled={!isSuperAdmin}
              onChange={(e) => setSysMins(Math.max(0, Math.min(59, Number(e.target.value) || 0)))}
              className="w-14 bg-transparent text-center text-sm font-bold text-etaam-ink outline-none"
              aria-label="دقائق افتراضي النظام"
            />
            <span className="text-xs text-etaam-ink-muted">د</span>
          </div>
          {isSuperAdmin ? (
            <button
              type="button"
              onClick={handleSaveSystemDefault}
              disabled={savingSystemDefault}
              className="etaam-btn-primary text-xs py-2 px-4"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{savingSystemDefault ? "جارٍ الحفظ..." : "حفظ الافتراضي"}</span>
            </button>
          ) : (
            <span className="text-[11px] text-etaam-ink-muted">للمدير العام فقط</span>
          )}
        </div>
      </section>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-etaam-border pb-3">
        {(
          [
            { id: "policies", label: `سياسات التصنيفات (${categories.length})`, icon: SlidersHorizontal },
            { id: "listings", label: `مراقبة الوجبات (${foodItems.length})`, icon: Clock },
            {
              id: "jobs",
              label: `المهام الخلفية والإعادة (${stats.failedJobsCount} فاشلة)`,
              icon: RotateCcw,
            },
            { id: "history", label: `سجل تغييرات الصلاحية (${auditLogs.length})`, icon: History },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                active
                  ? "bg-etaam-primary text-white shadow-sm"
                  : "bg-etaam-soft/70 text-etaam-ink-muted hover:text-etaam-ink"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: Category Expiration Policies */}
      {activeTab === "policies" ? (
        <section className="etaam-card overflow-hidden">
          <div className="p-5 border-b border-etaam-border flex items-center justify-between">
            <div>
              <h2 className="font-display font-extrabold text-base text-etaam-ink">
                سياسات الصلاحية حسب تصنيف الطعام
              </h2>
              <p className="text-xs text-etaam-ink-muted mt-0.5">
                حدد مدة الصلاحية الافتراضية لكل تصنيف بالساعات والدقائق، أو عطّل سياسة التصنيف للرجوع إلى افتراضي النظام
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="bg-etaam-canvas/70 text-xs text-etaam-ink-muted border-b border-etaam-border">
                <tr>
                  <th className="py-3 px-4 font-bold">التصنيف</th>
                  <th className="py-3 px-4 font-bold">حالة السياسة</th>
                  <th className="py-3 px-4 font-bold">المدة (ساعات / دقائق)</th>
                  <th className="py-3 px-4 font-bold">المدة الفعّالة</th>
                  <th className="py-3 px-4 font-bold">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-etaam-border/70">
                {categories.map((cat) => {
                  const draft = categoryDrafts[cat.id] ?? {
                    ...splitHoursMinutes(cat.defaultExpiryMinutes),
                    enabled: cat.expiryPolicyEnabled !== false,
                  };
                  const draftTotal = combineHoursMinutes(draft.hours, draft.minutes);
                  const isDirty =
                    draftTotal !== cat.defaultExpiryMinutes ||
                    draft.enabled !== (cat.expiryPolicyEnabled !== false);

                  return (
                    <tr key={cat.id} className="hover:bg-etaam-soft/40 transition-colors">
                      <td className="py-3.5 px-4">
                        <p className="font-bold text-etaam-ink">{cat.nameAr}</p>
                        <p className="text-xs text-etaam-ink-muted">
                          {cat.requiresCooling ? "❄️ يتطلب حاوية مبردة" : "🧡 حاوية عادية أو مبردة"}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={draft.enabled}
                            onChange={(e) =>
                              setCategoryDrafts((prev) => ({
                                ...prev,
                                [cat.id]: { ...draft, enabled: e.target.checked },
                              }))
                            }
                            className="h-4 w-4 accent-orange-500 rounded"
                          />
                          <span
                            className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                              draft.enabled
                                ? "bg-etaam-light text-etaam-primary"
                                : "bg-etaam-soft text-etaam-ink-muted"
                            }`}
                          >
                            {draft.enabled ? "مفعّلة" : "معطّلة (افتراضي النظام)"}
                          </span>
                        </label>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="inline-flex items-center gap-2">
                          <div className="flex items-center gap-1 bg-etaam-canvas border border-etaam-border rounded-lg px-2 py-1">
                            <input
                              type="number"
                              min={0}
                              max={168}
                              value={draft.hours}
                              disabled={!draft.enabled}
                              onChange={(e) =>
                                setCategoryDrafts((prev) => ({
                                  ...prev,
                                  [cat.id]: {
                                    ...draft,
                                    hours: Math.max(0, Number(e.target.value) || 0),
                                  },
                                }))
                              }
                              className="w-12 bg-transparent text-center font-bold text-etaam-ink outline-none disabled:opacity-40"
                            />
                            <span className="text-xs text-etaam-ink-muted">ساعة</span>
                          </div>
                          <div className="flex items-center gap-1 bg-etaam-canvas border border-etaam-border rounded-lg px-2 py-1">
                            <input
                              type="number"
                              min={0}
                              max={59}
                              value={draft.minutes}
                              disabled={!draft.enabled}
                              onChange={(e) =>
                                setCategoryDrafts((prev) => ({
                                  ...prev,
                                  [cat.id]: {
                                    ...draft,
                                    minutes: Math.max(
                                      0,
                                      Math.min(59, Number(e.target.value) || 0)
                                    ),
                                  },
                                }))
                              }
                              className="w-12 bg-transparent text-center font-bold text-etaam-ink outline-none disabled:opacity-40"
                            />
                            <span className="text-xs text-etaam-ink-muted">دقيقة</span>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs font-bold text-etaam-ink">
                        {draft.enabled
                          ? formatDurationAr(draftTotal)
                          : `${formatDurationAr(systemDefaultMinutes)} (افتراضي النظام)`}
                      </td>
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => handleSaveCategoryPolicy(cat)}
                          disabled={!isDirty || savingCatId === cat.id}
                          className="etaam-btn-primary text-xs py-1.5 px-3.5 disabled:opacity-45"
                        >
                          <Save className="h-3.5 w-3.5" />
                          <span>{savingCatId === cat.id ? "جارٍ الحفظ..." : "حفظ"}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* TAB 2: Active & Expired Food Listings */}
      {activeTab === "listings" ? (
        <section className="etaam-card overflow-hidden">
          <div className="p-5 border-b border-etaam-border flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-extrabold text-base text-etaam-ink">
                متابعة صلاحية منشورات الطعام
              </h2>
              <p className="text-xs text-etaam-ink-muted mt-0.5">
                عرض تاريخ الانتهاء والوقت المتبقي لحظياً مع إمكانية تخصيص مدة مستقلة لأي وجبة
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "active", label: "النشطة" },
                  { id: "expiring_soon", label: "تنتهي قريباً" },
                  { id: "expired", label: "منتهية الصلاحية" },
                  { id: "all", label: "الكل" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setListingFilter(f.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    listingFilter === f.id
                      ? "bg-etaam-primary text-white"
                      : "bg-etaam-soft text-etaam-ink-muted hover:text-etaam-ink"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="bg-etaam-canvas/70 text-xs text-etaam-ink-muted border-b border-etaam-border">
                <tr>
                  <th className="py-3 px-4 font-bold">الوجبة / الحاوية</th>
                  <th className="py-3 px-4 font-bold">الحالة</th>
                  <th className="py-3 px-4 font-bold">مصدر السياسة</th>
                  <th className="py-3 px-4 font-bold">تاريخ الانتهاء</th>
                  <th className="py-3 px-4 font-bold">الوقت المتبقي</th>
                  <th className="py-3 px-4 font-bold">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-etaam-border/70">
                {filteredListings.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-xs text-etaam-ink-muted">
                      لا توجد وجبات مطابقة لهذا التصنيف حالياً.
                    </td>
                  </tr>
                ) : (
                  filteredListings.map((item) => {
                    const rem = formatRemainingTimeAr(item.expiresAt, now);
                    const sourceKey: ExpiryPolicySource =
                      item.customExpiryMinutes
                        ? "custom"
                        : item.expiryPolicySource ?? "category";
                    const srcMeta = SOURCE_LABELS_AR[sourceKey];
                    return (
                      <tr key={item.id} className="hover:bg-etaam-soft/40 transition-colors">
                        <td className="py-3.5 px-4">
                          <p className="font-bold text-etaam-ink">{item.title}</p>
                          <p className="text-xs text-etaam-ink-muted">
                            {item.categoryNameAr} • {item.binName}
                          </p>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-etaam-soft text-etaam-ink">
                            {FOOD_STATUS_LABELS_AR[item.status]}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${srcMeta.badge}`}
                          >
                            {srcMeta.label}
                            {item.customExpiryMinutes
                              ? ` (${formatDurationAr(item.customExpiryMinutes)})`
                              : item.appliedExpiryMinutes
                                ? ` (${formatDurationAr(item.appliedExpiryMinutes)})`
                                : ""}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-etaam-ink tabular-nums">
                          {formatDateTimeAr(item.expiresAt)}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-bold ${
                              rem.isExpired
                                ? "text-etaam-danger"
                                : rem.isExpiringSoon
                                  ? "text-etaam-amber"
                                  : "text-emerald-600 dark:text-emerald-400"
                            }`}
                          >
                            <Clock className="h-3.5 w-3.5" />
                            <span>{rem.label}</span>
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <button
                            type="button"
                            onClick={() => openListingModal(item)}
                            className="etaam-btn-secondary text-xs py-1.5 px-3"
                          >
                            تخصيص المدة
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* TAB 3: Background Jobs & Retries */}
      {activeTab === "jobs" ? (
        <section className="etaam-card overflow-hidden">
          <div className="p-5 border-b border-etaam-border flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-extrabold text-base text-etaam-ink">
                المهام الخلفية وسجل إعادة المحاولة
              </h2>
              <p className="text-xs text-etaam-ink-muted mt-0.5">
                رصد محاولات إرسال الإشعارات وإنهاء الصلاحية، وإعادة تشغيل أي عملية فاشلة دون تكرار
              </p>
            </div>
            <button
              type="button"
              onClick={handleRunSweep}
              disabled={runningSweep}
              className="etaam-btn-primary text-xs py-2 px-4"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${runningSweep ? "animate-spin" : ""}`} />
              <span>{runningSweep ? "جارٍ التشغيل..." : "تشغيل الفحص الآن"}</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="bg-etaam-canvas/70 text-xs text-etaam-ink-muted border-b border-etaam-border">
                <tr>
                  <th className="py-3 px-4 font-bold">المهمة</th>
                  <th className="py-3 px-4 font-bold">الحالة</th>
                  <th className="py-3 px-4 font-bold">المحاولات</th>
                  <th className="py-3 px-4 font-bold">آخر خطأ</th>
                  <th className="py-3 px-4 font-bold">آخر تحديث</th>
                  <th className="py-3 px-4 font-bold">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-etaam-border/70">
                {jobs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-xs text-etaam-ink-muted">
                      لا توجد مهام خلفية مسجلة حتى الآن.
                    </td>
                  </tr>
                ) : (
                  jobs.map((job) => (
                    <tr key={job.id} className="hover:bg-etaam-soft/40 transition-colors">
                      <td className="py-3.5 px-4">
                        <p className="font-bold text-etaam-ink text-xs">{job.summary || job.id}</p>
                        <p className="text-[11px] text-etaam-ink-muted font-mono">
                          {job.type} • {job.dedupeKey}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        {job.status === "succeeded" ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            نجحت
                          </span>
                        ) : job.status === "failed" ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-etaam-danger-light text-etaam-danger">
                            <XCircle className="h-3.5 w-3.5" />
                            فشلت
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-etaam-amber-light text-etaam-amber">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            قيد الانتظار
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-bold tabular-nums">
                        {job.attempts} / {job.maxAttempts}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-etaam-danger max-w-xs truncate">
                        {job.lastError || "—"}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-etaam-ink-muted tabular-nums">
                        {formatDateTimeAr(job.updatedAt)}
                      </td>
                      <td className="py-3.5 px-4">
                        {job.status !== "succeeded" ? (
                          <button
                            type="button"
                            onClick={() => handleRetryJob(job.id)}
                            disabled={retryingJobId === job.id}
                            className="etaam-btn-secondary text-xs py-1 px-3"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>{retryingJobId === job.id ? "جارٍ..." : "إعادة المحاولة"}</span>
                          </button>
                        ) : (
                          <span className="text-xs text-etaam-ink-muted">مكتملة</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* TAB 4: Expiration Audit History */}
      {activeTab === "history" ? (
        <section className="etaam-card overflow-hidden">
          <div className="p-5 border-b border-etaam-border">
            <h2 className="font-display font-extrabold text-base text-etaam-ink">
              سجل تغييرات سياسات الصلاحية والتدقيق الإداري
            </h2>
            <p className="text-xs text-etaam-ink-muted mt-0.5">
              يوثق كل تعديل مع المشرف المسؤول، القيمة السابقة، القيمة الجديدة، والوقت الدقيق
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="bg-etaam-canvas/70 text-xs text-etaam-ink-muted border-b border-etaam-border">
                <tr>
                  <th className="py-3 px-4 font-bold">المشرف</th>
                  <th className="py-3 px-4 font-bold">العملية</th>
                  <th className="py-3 px-4 font-bold">القيمة السابقة</th>
                  <th className="py-3 px-4 font-bold">القيمة الجديدة</th>
                  <th className="py-3 px-4 font-bold">الوقت</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-etaam-border/70">
                {auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-xs text-etaam-ink-muted">
                      لا توجد تغييرات مسجلة على سياسات الصلاحية حتى الآن.
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-etaam-soft/40 transition-colors">
                      <td className="py-3.5 px-4">
                        <p className="font-bold text-xs text-etaam-ink">{log.actorName}</p>
                        <p className="text-[11px] text-etaam-ink-muted">{log.actorRole}</p>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-etaam-ink font-medium">
                        {log.summary}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-etaam-ink-muted">
                        {summarizeAuditValues(log.previousValue)}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-etaam-primary font-semibold">
                        {summarizeAuditValues(log.newValue)}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-etaam-ink-muted tabular-nums">
                        {formatDateTimeAr(log.createdAt)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* Custom Expiration Modal for Individual Listing */}
      {editingItem ? (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="etaam-card w-full max-w-md p-6 space-y-5 relative">
            <button
              type="button"
              onClick={() => setEditingItem(null)}
              className="absolute top-4 left-4 p-1.5 rounded-lg text-etaam-ink-muted hover:bg-etaam-soft"
              aria-label="إغلاق"
            >
              <X className="h-4 w-4" />
            </button>

            <div>
              <h3 className="font-display font-extrabold text-lg text-etaam-ink">
                تخصيص مدة صلاحية الوجبة
              </h3>
              <p className="text-xs text-etaam-ink-muted mt-1">
                {editingItem.title} ({editingItem.categoryNameAr})
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-etaam-ink mb-1.5">الساعات</label>
                <input
                  type="number"
                  min={0}
                  max={168}
                  value={customHours}
                  onChange={(e) => setCustomHours(Math.max(0, Number(e.target.value) || 0))}
                  className="etaam-input w-full"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-etaam-ink mb-1.5">الدقائق</label>
                <input
                  type="number"
                  min={0}
                  max={59}
                  value={customMins}
                  onChange={(e) =>
                    setCustomMins(Math.max(0, Math.min(59, Number(e.target.value) || 0)))
                  }
                  className="etaam-input w-full"
                />
              </div>
            </div>

            <p className="text-xs text-etaam-ink-muted">
              تُحتسب المدة المخصصة انطلاقاً من وقت الإيداع/النشر الفعلي:{" "}
              <strong className="text-etaam-ink">
                {formatDateTimeAr(editingItem.depositedAt || editingItem.publishedAt)}
              </strong>
            </p>

            {editingItem.status === "expired" ? (
              <label className="flex items-center gap-2 text-xs font-bold text-etaam-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={reactivateIfFuture}
                  onChange={(e) => setReactivateIfFuture(e.target.checked)}
                  className="h-4 w-4 accent-orange-500 rounded"
                />
                <span>إعادة تفعيل الوجبة كمتاحة إذا كان وقت الانتهاء الجديد في المستقبل</span>
              </label>
            ) : null}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              {editingItem.customExpiryMinutes ? (
                <button
                  type="button"
                  onClick={() => handleSaveCustomListing(true)}
                  disabled={savingListing}
                  className="etaam-btn-secondary text-xs py-2 px-3"
                >
                  إلغاء التخصيص
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => handleSaveCustomListing(false)}
                disabled={savingListing}
                className="etaam-btn-primary text-xs py-2 px-4"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{savingListing ? "جارٍ الحفظ..." : "حفظ المدة المخصصة"}</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
