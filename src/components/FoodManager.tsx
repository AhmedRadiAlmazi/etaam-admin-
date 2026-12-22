"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import {
  UtensilsCrossed,
  Flag,
  Clock,
  Trash2,
  X,
  User,
  Smartphone,
  MapPin,
  Snowflake,
  Star,
  Eye,
  CheckCircle2,
  ShieldAlert,
  Search,
  RotateCcw,
  Download,
  Pencil,
  LayoutGrid,
  List,
} from "lucide-react";
import {
  FOOD_STATUS_LABELS_AR,
  type DeviceRecord,
  type FoodItemRecord,
  type FoodItemStatus,
} from "@/types";
import { adminFetch } from "@/lib/utils/admin-fetch";
import { exportRowsToCsv } from "@/lib/utils/csv-export";
import { useAdminFeedback } from "./AdminFeedbackProvider";
import { SearchableSelect } from "./SearchableSelect";

function formatShortDate(iso: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("ar-EG", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatFullDate(iso: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("ar-SA", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(d);
}

const PLATFORM_LABELS: Record<string, string> = {
  android: "أندرويد (Android)",
  ios: "آيفون (iOS)",
  web: "متصفح ويب (Web)",
  other: "جهاز آخر",
};

export function FoodManager({
  initialItems,
  devices,
}: {
  initialItems: FoodItemRecord[];
  devices: DeviceRecord[];
}) {
  const router = useRouter();
  const { confirm, toast } = useAdminFeedback();
  const [filter, setFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [viewMode, setViewMode] = useState<"table" | "board">("table");
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropColumn, setDropColumn] = useState<FoodItemStatus | null>(null);
  const [selectedItem, setSelectedItem] = useState<FoodItemRecord | null>(null);
  const [editingFields, setEditingFields] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedItem) {
      setEditingFields(false);
      return;
    }
    setEditTitle(selectedItem.title);
    setEditDescription(selectedItem.description);
    setEditingFields(false);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedItem(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedItem]);

  async function handleSaveTextEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedItem) return;
    setError(null);
    setBusy(true);
    try {
      await adminFetch("/api/food", {
        method: "PATCH",
        body: JSON.stringify({
          id: selectedItem.id,
          title: editTitle,
          description: editDescription,
        }),
      });
      setSelectedItem((prev) =>
        prev
          ? {
              ...prev,
              title: editTitle.trim() || prev.title,
              description: editDescription.trim(),
            }
          : null
      );
      setEditingFields(false);
      toast.success("تم التعديل", "تم حفظ تعديلات الإعلان بنجاح.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر تعديل بيانات الإعلان");
    } finally {
      setBusy(false);
    }
  }

  const deviceLookup = useMemo(() => {
    const byDeviceId = new Map<string, DeviceRecord>();
    const byUid = new Map<string, DeviceRecord>();
    for (const dev of devices) {
      if (dev.deviceId) byDeviceId.set(dev.deviceId, dev);
      if (dev.uid) byUid.set(dev.uid, dev);
    }
    return { byDeviceId, byUid };
  }, [devices]);

  function findDeviceForItem(item: FoodItemRecord): DeviceRecord | undefined {
    if (item.donorDeviceId && deviceLookup.byDeviceId.has(item.donorDeviceId)) {
      return deviceLookup.byDeviceId.get(item.donorDeviceId);
    }
    if (item.donorUid && deviceLookup.byUid.has(item.donorUid)) {
      return deviceLookup.byUid.get(item.donorUid);
    }
    return undefined;
  }

  const activeItemsCount = useMemo(
    () => initialItems.filter((item) => item.status !== "deleted").length,
    [initialItems]
  );

  const deletedItemsCount = useMemo(
    () => initialItems.filter((item) => item.status === "deleted").length,
    [initialItems]
  );

  const categoryNames = useMemo(
    () =>
      Array.from(
        new Set(initialItems.map((i) => i.categoryNameAr.trim()).filter(Boolean))
      ).sort(),
    [initialItems]
  );

  const visible = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return initialItems.filter((item) => {
      if (filter === "all") {
        if (item.status === "deleted") return false;
      } else if (item.status !== filter) {
        return false;
      }
      if (categoryFilter !== "all" && item.categoryNameAr.trim() !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      const dev = findDeviceForItem(item);
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.binName.toLowerCase().includes(q) ||
        item.categoryNameAr.toLowerCase().includes(q) ||
        item.donorDisplayName.toLowerCase().includes(q) ||
        (dev?.donorDisplayName ?? "").toLowerCase().includes(q)
      );
    });
  }, [initialItems, filter, categoryFilter, searchQuery, deviceLookup]);

  function handleExportCsv() {
    exportRowsToCsv(
      "etaam-food-items",
      [
        { header: "المعرف", value: (i) => i.id },
        { header: "العنوان", value: (i) => i.title },
        { header: "التصنيف", value: (i) => i.categoryNameAr },
        { header: "الحاوية", value: (i) => i.binName },
        { header: "الحالة", value: (i) => FOOD_STATUS_LABELS_AR[i.status] ?? i.status },
        { header: "الناشر", value: (i) => i.donorDisplayName || i.donorUid || i.donorDeviceId },
        { header: "التبريد", value: (i) => (i.requiresCooling ? "يتطلب تبريد" : "عادي") },
        { header: "التقييم", value: (i) => i.averageRating },
        { header: "البلاغات", value: (i) => i.reportCount },
        { header: "تاريخ النشر", value: (i) => i.publishedAt },
        { header: "تاريخ الانتهاء", value: (i) => i.expiresAt },
      ],
      visible
    );
  }

  async function handleStatusChange(id: string, status: FoodItemStatus) {
    setError(null);
    setFeedback(null);
    setBusy(true);
    try {
      const res = (await adminFetch("/api/food", {
        method: "PATCH",
        body: JSON.stringify({ id, status }),
      })) as { restored?: boolean; apologySent?: boolean; pushSent?: boolean };

      if (selectedItem?.id === id) {
        setSelectedItem({ ...selectedItem, status });
      }
      if (res.restored && res.apologySent) {
        const msg = "تمت استعادة المنشور وإرسال إشعار اعتذار لطيف للناشر.";
        setFeedback(msg);
        toast.success("تمت الاستعادة وإرسال الاعتذار", msg);
      } else {
        setFeedback("تم تحديث حالة المنشور بنجاح.");
        toast.success("تم تحديث الحالة", "تم حفظ الحالة الجديدة للمنشور في Firestore.");
      }
      router.refresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "تعذر تحديث حالة الإعلان";
      setError(msg);
      toast.error("تعذر التحديث", msg);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteItem(item: FoodItemRecord, permanent = false) {
    const confirmed = await confirm(
      permanent
        ? {
            title: `حذف نهائي للمنشور «${item.title}»؟`,
            description:
              "سيتم مسح هذا المنشور نهائياً من قاعدة البيانات ولن يمكن استرجاعه لاحقاً.",
            confirmLabel: "مسح نهائياً",
            cancelLabel: "تراجع",
            tone: "danger",
          }
        : {
            title: `حذف المنشور «${item.title}»؟`,
            description:
              "سيتم نقل هذا المنشور إلى تبويب «المحذوفة» وإخفاؤه فوراً من تطبيق المستخدمين.",
            note: "سيتم تلقائياً إرسال إشعار تحذير (بلون الخطر) للناشر بأن المنشور مخالف لسياسات المنصة وسيتم حظره نهائياً في حال تكرار المخالفة.",
            confirmLabel: "نعم، حذف وإرسال التحذير",
            cancelLabel: "تراجع",
            tone: "danger",
          }
    );
    if (!confirmed) return;

    // Close the details modal immediately upon confirmation
    if (selectedItem?.id === item.id) {
      setSelectedItem(null);
    }

    setError(null);
    setFeedback(null);
    setBusy(true);
    try {
      const url = `/api/food?id=${encodeURIComponent(item.id)}${permanent ? "&permanent=true" : ""}`;
      const res = (await adminFetch(url, {
        method: "DELETE",
      })) as { warningSent?: boolean; pushSent?: boolean };

      if (permanent) {
        const msg = `تم مسح المنشور «${item.title}» نهائياً من قاعدة البيانات.`;
        setFeedback(msg);
        toast.success("تم المسح النهائي", msg);
      } else if (res.warningSent && res.pushSent) {
        const msg = `تم نقل المنشور «${item.title}» إلى المحذوفات وإرسال إشعار خطر فوري للناشر.`;
        setFeedback(msg);
        toast.success("تم الحذف وإرسال التحذير", msg);
      } else if (res.warningSent) {
        const msg = `تم نقل المنشور «${item.title}» إلى المحذوفات وحفظ إشعار الخطر في صندوق الناشر.`;
        setFeedback(msg);
        toast.success("تم الحذف وحفظ التحذير", msg);
      } else {
        const msg = `تم نقل المنشور «${item.title}» إلى المحذوفات.`;
        setFeedback(msg);
        toast.success("تم الحذف", msg);
      }
      router.refresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "تعذر حذف المنشور";
      setError(msg);
      toast.error("تعذر حذف المنشور", msg);
    } finally {
      setBusy(false);
    }
  }

  const selectedDevice = selectedItem
    ? findDeviceForItem(selectedItem)
    : undefined;

  return (
    <div className="space-y-5">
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

      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            { key: "all", label: `الكل (${activeItemsCount})`, danger: false },
            ...Object.entries(FOOD_STATUS_LABELS_AR)
              .filter(([key]) => key !== "deleted")
              .map(([key, label]) => ({
                key,
                label,
                danger: false,
              })),
            {
              key: "deleted",
              label: `المحذوفة (${deletedItemsCount})`,
              danger: true,
            },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all active:scale-[0.98] inline-flex items-center gap-1.5 ${
                filter === tab.key
                  ? tab.danger
                    ? "bg-etaam-danger text-white border-etaam-danger shadow-sm"
                    : "bg-etaam-primary text-white border-etaam-primary shadow-sm"
                  : tab.danger
                    ? "bg-etaam-danger-light/60 text-etaam-danger border-etaam-danger/25 hover:bg-etaam-danger-light"
                    : "bg-etaam-surface text-etaam-ink-muted border-etaam-border hover:bg-etaam-soft hover:text-etaam-ink"
              }`}
            >
              {tab.danger ? <Trash2 className="h-3.5 w-3.5" /> : null}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          <div className="w-full sm:w-44">
            <SearchableSelect
              size="sm"
              value={categoryFilter}
              onChange={setCategoryFilter}
              options={[
                { value: "all", label: "كل التصنيفات" },
                ...categoryNames.map((cat) => ({ value: cat, label: cat })),
              ]}
              ariaLabel="تصفية بالتصنيف"
            />
          </div>

          <div className="relative flex-1 sm:w-64">
            <Search className="h-4 w-4 text-etaam-ink-muted absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث بالعنوان، الناشر، أو الحاوية..."
              className="etaam-input pr-9 py-2 text-xs"
            />
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={visible.length === 0}
            className="etaam-btn-secondary py-2 px-3 text-xs shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>تصدير CSV ({visible.length})</span>
          </button>

          <div className="inline-flex items-center p-0.5 rounded-xl bg-etaam-canvas border border-etaam-border shrink-0">
            <button
              type="button"
              onClick={() => setViewMode("table")}
              aria-label="عرض جدولي"
              title="عرض جدولي"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                viewMode === "table"
                  ? "bg-etaam-primary text-white shadow-sm"
                  : "text-etaam-ink-muted hover:text-etaam-ink"
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">جدول</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("board")}
              aria-label="عرض لوحة متابعة"
              title="عرض لوحة متابعة (سحب وإفلات)"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                viewMode === "board"
                  ? "bg-etaam-primary text-white shadow-sm"
                  : "text-etaam-ink-muted hover:text-etaam-ink"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">لوحة</span>
            </button>
          </div>
        </div>
      </div>

      {viewMode === "board" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
          {(
            [
              { key: "pending_deposit", label: "بانتظار الإيداع", accent: "text-etaam-amber bg-etaam-amber-light border-etaam-amber/25" },
              { key: "available", label: "متاح الآن", accent: "text-etaam-primary bg-etaam-light border-etaam-primary/25" },
              { key: "claimed", label: "تم الاستلام", accent: "text-etaam-cooling bg-etaam-cooling-light border-etaam-cooling/25" },
              { key: "expired", label: "منتهي", accent: "text-etaam-ink-muted bg-etaam-soft border-etaam-border" },
            ] as { key: FoodItemStatus; label: string; accent: string }[]
          ).map((col) => {
            const colItems = visible.filter((item) => item.status === col.key);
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
                  const targetItem = initialItems.find((i) => i.id === id);
                  if (!targetItem || targetItem.status === col.key) return;
                  void handleStatusChange(id, col.key);
                }}
                className={`etaam-console-panel p-3.5 min-h-[260px] transition-all duration-200 ${
                  isOver
                    ? "ring-2 ring-etaam-primary/60 border-etaam-primary bg-etaam-light/25"
                    : ""
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-3 px-1">
                  <span className={`inline-flex items-center gap-1.5 text-xs font-extrabold px-2.5 py-1 rounded-full border ${col.accent}`}>
                    {col.label}
                  </span>
                  <span className="text-xs font-extrabold text-etaam-ink-muted tabular-nums">
                    {colItems.length}
                  </span>
                </div>

                <div className="space-y-2.5">
                  {colItems.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-etaam-border/80 py-8 px-3 text-center text-[11px] text-etaam-ink-muted">
                      اسحب إعلاناً وأفلته هنا
                    </div>
                  ) : (
                    colItems.map((item) => (
                      <div
                        key={item.id}
                        draggable={!busy}
                        onDragStart={(e) => {
                          setDraggedId(item.id);
                          e.dataTransfer.setData("text/plain", item.id);
                          e.dataTransfer.effectAllowed = "move";
                        }}
                        onDragEnd={() => {
                          setDraggedId(null);
                          setDropColumn(null);
                        }}
                        onClick={() => setSelectedItem(item)}
                        className={`group rounded-2xl bg-etaam-canvas/70 border border-etaam-border p-3.5 cursor-grab active:cursor-grabbing hover:border-etaam-primary/40 hover:shadow-sm transition-all relative ${
                          draggedId === item.id ? "opacity-50 scale-[0.98]" : ""
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-bold text-xs text-etaam-ink leading-snug line-clamp-2">
                            {item.title}
                          </p>
                          {item.requiresCooling ? (
                            <span
                              title="يتطلب تبريد"
                              className="shrink-0 h-6 w-6 rounded-lg bg-etaam-cooling-light text-etaam-cooling flex items-center justify-center"
                            >
                              <Snowflake className="h-3.5 w-3.5" />
                            </span>
                          ) : null}
                        </div>

                        <p className="text-[11px] text-etaam-ink-muted mt-1.5 truncate flex items-center gap-1">
                          <MapPin className="h-3 w-3 shrink-0" />
                          <span>{item.binName || "—"}</span>
                        </p>

                        <div className="flex items-center justify-between gap-2 mt-3 pt-2.5 border-t border-etaam-border/60">
                          <span className="text-[10.5px] font-semibold text-etaam-ink-muted truncate">
                            {item.categoryNameAr}
                          </span>
                          {col.key === "claimed" ? (
                            <span className="etaam-stamp text-etaam-cooling text-[9.5px] py-0.5 px-2">
                              تم الاستلام
                            </span>
                          ) : col.key === "expired" ? (
                            <span className="etaam-stamp text-etaam-ink-muted text-[9.5px] py-0.5 px-2">
                              منتهي
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold text-etaam-ink-muted tabular-nums">
                              {formatShortDate(item.publishedAt)}
                            </span>
                          )}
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
      <div className="etaam-card overflow-hidden">
        {visible.length === 0 ? (
          <div className="p-12 flex flex-col items-center justify-center text-center">
            <div className="h-12 w-12 rounded-2xl bg-etaam-canvas text-etaam-primary flex items-center justify-center mb-3">
              <UtensilsCrossed className="h-5 w-5" />
            </div>
            <p className="text-sm font-semibold text-etaam-ink">
              لا توجد إعلانات طعام مطابقة حالياً
            </p>
            <p className="text-xs text-etaam-ink-muted mt-1">
              ستظهر الإعلانات الحقيقية هنا فور نشرها من تطبيق إطعام.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-etaam-soft/60 border-b border-etaam-border text-xs font-semibold text-etaam-ink-muted">
                <tr>
                  <th className="py-3.5 px-5">الطعام</th>
                  <th className="py-3.5 px-4">التصنيف</th>
                  <th className="py-3.5 px-4">الحاوية</th>
                  <th className="py-3.5 px-4">النشر / الانتهاء</th>
                  <th className="py-3.5 px-4">البلاغات</th>
                  <th className="py-3.5 px-5">الإجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-etaam-border/60">
                {visible.map((item) => (
                  <tr
                    key={item.id}
                    onClick={() => setSelectedItem(item)}
                    className="hover:bg-etaam-canvas/60 transition-colors cursor-pointer group"
                  >
                    <td className="py-3.5 px-5">
                      <div className="flex items-center gap-3">
                        {item.imageUrl ? (
                          <img
                            src={item.imageUrl}
                            alt={item.title}
                            className="h-11 w-11 rounded-xl object-cover border border-etaam-border shrink-0"
                          />
                        ) : (
                          <div className="h-11 w-11 rounded-xl bg-etaam-light text-etaam-primary flex items-center justify-center shrink-0">
                            <UtensilsCrossed className="h-4 w-4" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-semibold text-etaam-ink group-hover:text-etaam-primary transition-colors truncate">
                            {item.title}
                          </p>
                          {item.description ? (
                            <p className="text-xs text-etaam-ink-muted truncate max-w-xs">
                              {item.description}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-etaam-ink-muted">
                      {item.categoryNameAr}
                    </td>
                    <td className="py-3.5 px-4 text-etaam-ink-muted">
                      {item.binName}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-etaam-ink-muted tabular-nums">
                      <div className="flex items-center gap-1">
                        <Clock className="h-3 w-3 shrink-0" />
                        <span>{formatShortDate(item.publishedAt)}</span>
                      </div>
                      <p className="text-[11px] text-etaam-ink-muted/80 mt-0.5">
                        ينتهي: {formatShortDate(item.expiresAt)}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 tabular-nums">
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-semibold ${
                          item.reportCount > 0
                            ? "text-etaam-danger"
                            : "text-etaam-ink-muted"
                        }`}
                      >
                        {item.reportCount > 0 ? (
                          <Flag className="h-3 w-3" />
                        ) : null}
                        {item.reportCount}
                      </span>
                    </td>
                    <td
                      className="py-3.5 px-5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center gap-2">
                        <SearchableSelect
                          size="sm"
                          disabled={busy}
                          value={item.status}
                          onChange={(val) =>
                            handleStatusChange(item.id, val as FoodItemStatus)
                          }
                          options={Object.entries(FOOD_STATUS_LABELS_AR).map(
                            ([val, label]) => ({ value: val, label })
                          )}
                          className="w-36"
                          ariaLabel="حالة الإعلان"
                        />
                        <button
                          type="button"
                          onClick={() => setSelectedItem(item)}
                          title="عرض تفاصيل المنشور والناشر"
                          className="p-1.5 rounded-lg text-etaam-ink-muted hover:text-etaam-primary hover:bg-etaam-light transition-colors"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        {item.status === "deleted" ? (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                handleStatusChange(item.id, "available")
                              }
                              title="استعادة المنشور"
                              className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-500/10 transition-colors"
                            >
                              <RotateCcw className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleDeleteItem(item, true)}
                              title="مسح نهائي من قاعدة البيانات"
                              className="p-1.5 rounded-lg text-etaam-danger hover:bg-etaam-danger-light transition-colors"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDeleteItem(item, false)}
                            title="حذف المنشور وإرسال تحذير للناشر"
                            className="p-1.5 rounded-lg text-etaam-danger hover:bg-etaam-danger-light transition-colors"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      )}

      {/* Full Food Post Details + Publisher & Device Info Modal (Portal to body) */}
      {selectedItem && typeof document !== "undefined"
        ? createPortal(
            <div
              dir="rtl"
              className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4 sm:p-6"
              onClick={() => setSelectedItem(null)}
            >
              <div
                className="etaam-card w-full max-w-4xl overflow-hidden max-h-[90dvh] flex flex-col shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-etaam-border bg-etaam-surface shrink-0">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display font-extrabold text-lg text-etaam-ink truncate">
                        {selectedItem.title}
                      </h3>
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-etaam-light text-etaam-primary">
                        {FOOD_STATUS_LABELS_AR[selectedItem.status]}
                      </span>
                    </div>
                    <p className="text-[11px] text-etaam-ink-muted font-mono mt-0.5">
                      ID: {selectedItem.id}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedItem(null)}
                    aria-label="إغلاق"
                    className="p-2 rounded-xl text-etaam-ink-muted hover:text-etaam-ink hover:bg-etaam-soft shrink-0"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                {/* Scrollable 2-Column Body */}
                <div className="p-6 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-6 bg-etaam-surface">
                  {/* Right Column: Food Photo + Description */}
                  <div className="lg:col-span-5 space-y-4">
                    {selectedItem.imageUrl ? (
                      <div className="rounded-2xl overflow-hidden border border-etaam-border bg-etaam-canvas aspect-square flex items-center justify-center">
                        <img
                          src={selectedItem.imageUrl}
                          alt={selectedItem.title}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ) : (
                      <div className="rounded-2xl border border-dashed border-etaam-border bg-etaam-canvas/60 aspect-square flex flex-col items-center justify-center text-etaam-ink-muted">
                        <UtensilsCrossed className="h-10 w-10 mb-2 opacity-50" />
                        <span className="text-xs font-semibold">
                          لم يتم إرفاق صورة مع هذا المنشور
                        </span>
                      </div>
                    )}

                    {editingFields ? (
                      <form
                        onSubmit={handleSaveTextEdit}
                        className="rounded-xl bg-etaam-canvas/80 border border-etaam-primary/30 p-3.5 space-y-2.5"
                      >
                        <p className="text-xs font-bold text-etaam-primary">
                          تعديل بيانات الإعلان
                        </p>
                        <input
                          required
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          placeholder="عنوان الوجبة"
                          className="etaam-input py-2 text-xs"
                        />
                        <textarea
                          rows={2}
                          value={editDescription}
                          onChange={(e) => setEditDescription(e.target.value)}
                          placeholder="وصف الوجبة"
                          className="etaam-input py-2 text-xs"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setEditingFields(false)}
                            className="etaam-btn-secondary py-1.5 px-3 text-xs"
                          >
                            إلغاء
                          </button>
                          <button
                            type="submit"
                            disabled={busy}
                            className="etaam-btn-primary py-1.5 px-3 text-xs"
                          >
                            حفظ
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="rounded-xl bg-etaam-canvas/70 border border-etaam-border/70 p-3.5">
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <p className="text-[11px] font-bold text-etaam-ink-muted">
                            وصف المنشور
                          </p>
                          <button
                            type="button"
                            onClick={() => setEditingFields(true)}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-etaam-primary hover:underline"
                          >
                            <Pencil className="h-3 w-3" />
                            <span>تعديل النص</span>
                          </button>
                        </div>
                        <p className="text-sm text-etaam-ink leading-relaxed">
                          {selectedItem.description || "لا يوجد وصف إضافي."}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Left Column: Metadata + Publisher & Device */}
                  <div className="lg:col-span-7 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="rounded-xl border border-etaam-border/70 bg-etaam-canvas/40 p-3.5 space-y-1">
                        <span className="text-etaam-ink-muted">
                          التصنيف والتبريد
                        </span>
                        <p className="font-bold text-etaam-ink flex items-center gap-1.5">
                          <span>{selectedItem.categoryNameAr || "—"}</span>
                          {selectedItem.requiresCooling ? (
                            <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-600 dark:text-sky-300">
                              <Snowflake className="h-3 w-3" />
                              مبرد
                            </span>
                          ) : null}
                        </p>
                      </div>

                      <div className="rounded-xl border border-etaam-border/70 bg-etaam-canvas/40 p-3.5 space-y-1">
                        <span className="text-etaam-ink-muted">الحاوية</span>
                        <p className="font-bold text-etaam-ink flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-etaam-primary shrink-0" />
                          <span>{selectedItem.binName || selectedItem.binId}</span>
                        </p>
                      </div>

                      <div className="rounded-xl border border-etaam-border/70 bg-etaam-canvas/40 p-3.5 space-y-1">
                        <span className="text-etaam-ink-muted">
                          وقت التحضير والنشر
                        </span>
                        <p className="font-semibold text-etaam-ink">
                          التحضير: {formatFullDate(selectedItem.preparedAt)}
                        </p>
                        <p className="text-etaam-ink-muted">
                          النشر: {formatFullDate(selectedItem.publishedAt)}
                        </p>
                      </div>

                      <div className="rounded-xl border border-etaam-border/70 bg-etaam-canvas/40 p-3.5 space-y-1">
                        <span className="text-etaam-ink-muted">
                          انتهاء الصلاحية والبلاغات
                        </span>
                        <p className="font-semibold text-etaam-ink">
                          ينتهي: {formatFullDate(selectedItem.expiresAt)}
                        </p>
                        <p className="flex items-center gap-3 pt-0.5">
                          <span
                            className={
                              selectedItem.reportCount > 0
                                ? "text-etaam-danger font-bold"
                                : "text-etaam-ink-muted"
                            }
                          >
                            البلاغات: {selectedItem.reportCount}
                          </span>
                          <span className="inline-flex items-center gap-1 text-etaam-amber font-bold">
                            <Star className="h-3 w-3" />
                            {selectedItem.ratingCount > 0
                              ? `${selectedItem.averageRating} (${selectedItem.ratingCount})`
                              : "لا تقييمات"}
                          </span>
                        </p>
                      </div>
                    </div>

                    {/* Publisher & Device Info Box */}
                    <div className="rounded-2xl border border-etaam-primary/25 bg-etaam-light/45 p-4 space-y-3">
                      <h4 className="font-bold text-sm text-etaam-ink flex items-center gap-2">
                        <User className="h-4 w-4 text-etaam-primary" />
                        <span>بيانات الناشر والجهاز</span>
                      </h4>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div>
                          <span className="text-etaam-ink-muted block">
                            اسم الناشر
                          </span>
                          <span className="font-bold text-etaam-ink">
                            {selectedItem.donorDisplayName ||
                              selectedDevice?.donorDisplayName ||
                              "متبرع مجهول (بدون اسم)"}
                          </span>
                        </div>

                        <div>
                          <span className="text-etaam-ink-muted block">
                            نوع الجلسة
                          </span>
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold mt-0.5 ${
                              selectedItem.donorHasAccount ||
                              selectedDevice?.hasAccount
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                            }`}
                          >
                            {selectedItem.donorHasAccount ||
                            selectedDevice?.hasAccount
                              ? "حساب مسجّل"
                              : "جلسة مجهولة (بدون حساب)"}
                          </span>
                        </div>

                        <div>
                          <span className="text-etaam-ink-muted block">
                            نوع الجهاز / المنصة
                          </span>
                          <span className="font-bold text-etaam-ink inline-flex items-center gap-1.5 mt-0.5">
                            <Smartphone className="h-3.5 w-3.5 text-etaam-indigo" />
                            <span>
                              {selectedDevice?.platform
                                ? (PLATFORM_LABELS[selectedDevice.platform] ??
                                  selectedDevice.platform)
                                : "غير مسجل"}
                            </span>
                          </span>
                        </div>

                        <div>
                          <span className="text-etaam-ink-muted block">
                            آخر نشاط للجهاز
                          </span>
                          <span className="font-semibold text-etaam-ink">
                            {selectedDevice?.lastActiveAt
                              ? formatFullDate(selectedDevice.lastActiveAt)
                              : "—"}
                          </span>
                        </div>

                        <div className="sm:col-span-2">
                          <span className="text-etaam-ink-muted block">
                            معرّف الجهاز (Device ID)
                          </span>
                          <code className="text-[11px] font-mono text-etaam-ink bg-etaam-surface px-2.5 py-1 rounded-lg border border-etaam-border inline-block mt-0.5 break-all">
                            {selectedItem.donorDeviceId ||
                              selectedDevice?.deviceId ||
                              "—"}
                          </code>
                        </div>

                        <div className="sm:col-span-2">
                          <span className="text-etaam-ink-muted block">
                            معرّف المستخدم (UID)
                          </span>
                          <code className="text-[11px] font-mono text-etaam-ink bg-etaam-surface px-2.5 py-1 rounded-lg border border-etaam-border inline-block mt-0.5 break-all">
                            {selectedItem.donorUid || "—"}
                          </code>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Modal Footer */}
                <div className="px-6 py-4 border-t border-etaam-border bg-etaam-canvas/60 flex flex-wrap items-center justify-between gap-3 shrink-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-etaam-ink-muted">
                      تغيير الحالة:
                    </span>
                    <SearchableSelect
                      size="sm"
                      disabled={busy}
                      value={selectedItem.status}
                      onChange={(val) =>
                        handleStatusChange(
                          selectedItem.id,
                          val as FoodItemStatus
                        )
                      }
                      options={Object.entries(FOOD_STATUS_LABELS_AR).map(
                        ([val, label]) => ({ value: val, label })
                      )}
                      className="w-40"
                      ariaLabel="تغيير حالة الإعلان"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedItem(null)}
                      className="etaam-btn-secondary text-xs py-2"
                    >
                      إغلاق
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        handleDeleteItem(
                          selectedItem,
                          selectedItem.status === "deleted"
                        )
                      }
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-etaam-danger text-white hover:brightness-95 transition-all active:scale-[0.98]"
                    >
                      <ShieldAlert className="h-4 w-4" />
                      <span>
                        {selectedItem.status === "deleted"
                          ? "مسح نهائياً من قاعدة البيانات"
                          : "حذف المنشور (وهمي / مخالف)"}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}
    </div>
  );
}
