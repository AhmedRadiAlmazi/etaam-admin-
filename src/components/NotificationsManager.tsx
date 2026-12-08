"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  Send,
  Trash2,
  CheckCircle2,
  Plus,
  X,
  Search,
  Download,
  User,
  MapPin,
  Globe,
  Pencil,
  Power,
} from "lucide-react";
import type { BinRecord, NotificationRecord } from "@/types";
import { adminFetch } from "@/lib/utils/admin-fetch";
import { exportRowsToCsv } from "@/lib/utils/csv-export";
import { SearchableSelect } from "./SearchableSelect";
import { useAdminFeedback } from "./AdminFeedbackProvider";

type NotificationScope = "general" | "personal" | "area";

const TYPE_META: Record<
  NotificationRecord["type"],
  { label: string; badgeClass: string }
> = {
  system: {
    label: "تنبيه نظام",
    badgeClass: "bg-etaam-soft text-etaam-ink-muted",
  },
  new_food_nearby: {
    label: "طعام جديد قريب",
    badgeClass: "bg-etaam-light text-etaam-primary",
  },
  food_expiring: {
    label: "قرب انتهاء الصلاحية",
    badgeClass: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  },
  violation_warning: {
    label: "تحذير مخالفة",
    badgeClass: "bg-etaam-danger-light text-etaam-danger",
  },
  restoration_apology: {
    label: "استعادة منشور",
    badgeClass: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  },
};

function getNotificationScope(item: NotificationRecord): NotificationScope {
  if (
    item.recipientUid ||
    item.type === "violation_warning" ||
    item.type === "restoration_apology"
  ) {
    return "personal";
  }
  if (item.targetGeohashPrefix || item.binId) {
    return "area";
  }
  return "general";
}

function getScopeLabel(
  item: NotificationRecord,
  binNameById: Map<string, string>
): string {
  const scope = getNotificationScope(item);
  if (scope === "personal") {
    return item.recipientUid
      ? `مخصص لمستخدم (${item.recipientUid.slice(0, 8)}…)`
      : "مخصص لمستخدم";
  }
  if (scope === "area") {
    if (item.binId && binNameById.has(item.binId)) {
      return `مخصص لحاوية: ${binNameById.get(item.binId)}`;
    }
    return item.targetGeohashPrefix
      ? `مخصص لمنطقة (${item.targetGeohashPrefix})`
      : "مخصص لمنطقة";
  }
  return "عام";
}

export function NotificationsManager({
  initialNotifications,
  bins,
}: {
  initialNotifications: NotificationRecord[];
  bins: BinRecord[];
}) {
  const router = useRouter();
  const { confirm, toast } = useAdminFeedback();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [binId, setBinId] = useState("");
  const [busy, setBusy] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingItem, setEditingItem] = useState<NotificationRecord | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editBody, setEditBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Filter state
  const [searchQuery, setSearchQuery] = useState("");
  const [scopeFilter, setScopeFilter] = useState<"all" | NotificationScope>("all");
  const [typeFilter, setTypeFilter] = useState<
    "all" | NotificationRecord["type"]
  >("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");

  const binNameById = useMemo(
    () => new Map(bins.map((b) => [b.id, b.name])),
    [bins]
  );

  const filteredNotifications = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return initialNotifications.filter((item) => {
      const scope = getNotificationScope(item);
      if (scopeFilter !== "all" && scope !== scopeFilter) return false;
      if (typeFilter !== "all" && item.type !== typeFilter) return false;
      if (statusFilter === "active" && !item.isActive) return false;
      if (statusFilter === "inactive" && item.isActive) return false;
      if (!q) return true;
      const binName = item.binId ? (binNameById.get(item.binId) ?? "") : "";
      return (
        item.title.toLowerCase().includes(q) ||
        item.body.toLowerCase().includes(q) ||
        (item.recipientUid ?? "").toLowerCase().includes(q) ||
        (item.targetGeohashPrefix ?? "").toLowerCase().includes(q) ||
        binName.toLowerCase().includes(q)
      );
    });
  }, [initialNotifications, searchQuery, scopeFilter, typeFilter, statusFilter, binNameById]);

  const counts = useMemo(() => {
    let general = 0;
    let personal = 0;
    let area = 0;
    for (const item of initialNotifications) {
      const s = getNotificationScope(item);
      if (s === "personal") personal++;
      else if (s === "area") area++;
      else general++;
    }
    return { general, personal, area };
  }, [initialNotifications]);

  function handleExportCsv() {
    exportRowsToCsv(
      "etaam-notifications",
      [
        { header: "المعرف", value: (r) => r.id },
        { header: "العنوان", value: (r) => r.title },
        { header: "النص", value: (r) => r.body },
        {
          header: "التصنيف",
          value: (r) => TYPE_META[r.type]?.label ?? r.type,
        },
        {
          header: "النطاق",
          value: (r) => getScopeLabel(r, binNameById),
        },
        { header: "معرف المستلم", value: (r) => r.recipientUid ?? "" },
        {
          header: "الحاوية",
          value: (r) => (r.binId ? binNameById.get(r.binId) ?? r.binId : ""),
        },
        { header: "المنطقة (Geohash)", value: (r) => r.targetGeohashPrefix ?? "" },
        { header: "تاريخ الإنشاء", value: (r) => r.createdAt },
      ],
      filteredNotifications
    );
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setBusy(true);
    try {
      await adminFetch("/api/notifications", {
        method: "POST",
        body: JSON.stringify({
          title,
          body,
          type: "system",
          binId: binId || null,
        }),
      });
      setTitle("");
      setBody("");
      setBinId("");
      setFeedback("تم نشر الإشعار وحفظه في Firestore بنجاح.");
      setShowCreateForm(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر إرسال الإشعار");
    } finally {
      setBusy(false);
    }
  }

  async function handleToggle(item: NotificationRecord) {
    setError(null);
    setBusy(true);
    try {
      await adminFetch("/api/notifications", {
        method: "PATCH",
        body: JSON.stringify({ id: item.id, isActive: !item.isActive }),
      });
      toast.success(
        item.isActive ? "تم الإيقاف" : "تم التفعيل",
        item.isActive
          ? "تم إيقاف وإخفاء الإشعار فوراً من التطبيق."
          : "تمت إعادة إظهار الإشعار في التطبيق."
      );
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر تحديث حالة الإشعار");
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingItem) return;
    setError(null);
    setBusy(true);
    try {
      await adminFetch("/api/notifications", {
        method: "PATCH",
        body: JSON.stringify({
          id: editingItem.id,
          title: editTitle,
          body: editBody,
        }),
      });
      setEditingItem(null);
      toast.success("تم التعديل", "تم حفظ تعديلات الإشعار بنجاح.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر تعديل الإشعار");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(item: NotificationRecord) {
    const ok = await confirm({
      title: `حذف الإشعار «${item.title}»؟`,
      description: "سيتم حذف هذا الإشعار نهائياً وإزالته فوراً من التطبيق.",
      confirmLabel: "نعم، حذف الإشعار",
      cancelLabel: "إلغاء",
      tone: "danger",
    });
    if (!ok) return;
    setError(null);
    setFeedback(null);
    setBusy(true);
    try {
      await adminFetch(`/api/notifications?id=${encodeURIComponent(item.id)}`, {
        method: "DELETE",
      });
      toast.success("تم الحذف", "تم حذف الإشعار نهائياً.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر حذف الإشعار");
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
              إشعارات المجتمع ({initialNotifications.length})
            </h2>
            <p className="text-xs text-etaam-ink-muted mt-0.5">
              عام: {counts.general} • مخصص لمستخدم: {counts.personal} • مخصص لمنطقة/حاوية: {counts.area}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredNotifications.length === 0}
              className="etaam-btn-secondary"
            >
              <Download className="h-4 w-4" />
              <span>تصدير CSV ({filteredNotifications.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setShowCreateForm(true)}
              className="etaam-btn-primary"
            >
              <Plus className="h-4 w-4" />
              <span>إنشاء إشعار جديد</span>
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSend} className="etaam-card p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-bold text-lg text-etaam-ink">
                إرسال تنبيه أو إشعار للمجتمع
              </h2>
              <p className="text-xs text-etaam-ink-muted mt-0.5">
                يمكنك توجيه الإشعار لمحيط حاوية محددة (عبر FCM) أو إرساله كتنبيه عام داخل التطبيق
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

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
                عنوان الإشعار *
              </label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="مثال: تم افتتاح حاوية مبردة جديدة في الحي"
                className="etaam-input"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
                النطاق الجغرافي (اختياري)
              </label>
              <SearchableSelect
                value={binId}
                onChange={setBinId}
                options={[
                  { value: "", label: "إشعار عام لجميع المستخدمين" },
                  ...bins.map((bin) => ({
                    value: bin.id,
                    label: `محيط: ${bin.name} (${bin.city})`,
                    keywords: `${bin.name} ${bin.city} ${bin.neighborhood}`,
                  })),
                ]}
                ariaLabel="النطاق الجغرافي"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
              نص الإشعار *
            </label>
            <textarea
              required
              rows={2}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="اكتب رسالة واضحة ومحترمة لمستخدمي إطعام..."
              className="etaam-input"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="etaam-btn-secondary"
            >
              إلغاء
            </button>
            <button type="submit" disabled={busy} className="etaam-btn-primary">
              <Send className="h-4 w-4" />
              <span>{busy ? "جاري الإرسال..." : "نشر الإشعار"}</span>
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter Bar */}
      <div className="etaam-card p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
        <div className="md:col-span-4 relative">
          <Search className="h-4 w-4 text-etaam-ink-muted absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="بحث بالعنوان، النص، معرف المستخدم، أو الحاوية..."
            className="etaam-input pr-10"
          />
        </div>

        <div className="md:col-span-3">
          <SearchableSelect
            value={scopeFilter}
            onChange={(val) => setScopeFilter(val as "all" | NotificationScope)}
            options={[
              { value: "all", label: `كل النطاقات (${initialNotifications.length})` },
              { value: "general", label: `عام (${counts.general})` },
              { value: "personal", label: `مخصص لمستخدم (${counts.personal})` },
              { value: "area", label: `مخصص لمنطقة / حاوية (${counts.area})` },
            ]}
            ariaLabel="تصفية بالنطاق"
          />
        </div>

        <div className="md:col-span-3">
          <SearchableSelect
            value={typeFilter}
            onChange={(val) =>
              setTypeFilter(val as "all" | NotificationRecord["type"])
            }
            options={[
              { value: "all", label: "كل التصنيفات" },
              { value: "system", label: "تنبيه نظام" },
              { value: "new_food_nearby", label: "طعام جديد قريب" },
              { value: "food_expiring", label: "قرب انتهاء الصلاحية" },
              { value: "violation_warning", label: "تحذير مخالفة" },
              { value: "restoration_apology", label: "استعادة منشور" },
            ]}
            ariaLabel="تصفية بالتصنيف"
          />
        </div>

        <div className="md:col-span-2">
          <SearchableSelect
            value={statusFilter}
            onChange={(val) =>
              setStatusFilter(val as "all" | "active" | "inactive")
            }
            options={[
              { value: "all", label: "كل الحالات" },
              { value: "active", label: "ظاهر ومفعّل" },
              { value: "inactive", label: "موقوف / مخفي" },
            ]}
            ariaLabel="تصفية بالحالة"
          />
        </div>
      </div>

      <div className="etaam-card overflow-hidden">
        <div className="px-6 py-4 border-b border-etaam-border/70 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-etaam-primary" />
            <h3 className="font-bold text-sm text-etaam-ink">
              سجل الإشعارات ({filteredNotifications.length} من {initialNotifications.length})
            </h3>
          </div>
          {(searchQuery || scopeFilter !== "all" || typeFilter !== "all" || statusFilter !== "all") ? (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setScopeFilter("all");
                setTypeFilter("all");
                setStatusFilter("all");
              }}
              className="text-xs font-semibold text-etaam-primary hover:underline"
            >
              إعادة ضبط الفلاتر
            </button>
          ) : null}
        </div>

        {filteredNotifications.length === 0 ? (
          <div className="p-12 text-center text-sm text-etaam-ink-muted">
            لا توجد إشعارات مطابقة للفلاتر المحددة.
          </div>
        ) : (
          <div className="divide-y divide-etaam-border/60">
            {filteredNotifications.map((item) => {
              const scope = getNotificationScope(item);
              const typeMeta = TYPE_META[item.type] ?? {
                label: item.type,
                badgeClass: "bg-etaam-soft text-etaam-ink-muted",
              };
              const scopeBadgeClass =
                scope === "personal"
                  ? "bg-violet-500/15 text-violet-700 dark:text-violet-300"
                  : scope === "area"
                    ? "bg-etaam-cooling-light text-etaam-cooling"
                    : "bg-etaam-soft text-etaam-ink-muted";

              return (
                <div
                  key={item.id}
                  className="px-6 py-4 flex items-start justify-between gap-4 hover:bg-etaam-canvas/40 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-sm text-etaam-ink">
                        {item.title}
                      </p>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${scopeBadgeClass}`}
                        title={item.recipientUid ? `UID: ${item.recipientUid}` : undefined}
                      >
                        {scope === "personal" ? (
                          <User className="h-3 w-3" />
                        ) : scope === "area" ? (
                          <MapPin className="h-3 w-3" />
                        ) : (
                          <Globe className="h-3 w-3" />
                        )}
                        <span>{getScopeLabel(item, binNameById)}</span>
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${typeMeta.badgeClass}`}
                      >
                        {typeMeta.label}
                      </span>
                    </div>
                    <p className="text-xs text-etaam-ink-muted mt-1 leading-relaxed">
                      {item.body}
                    </p>
                    {item.createdAt ? (
                      <p className="text-[11px] text-etaam-ink-muted/80 mt-1.5 tabular-nums">
                        {new Date(item.createdAt).toLocaleString("ar-YE")}
                      </p>
                    ) : null}
                  </div>

                  <div className="shrink-0 flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleToggle(item)}
                      className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg transition-colors ${
                        item.isActive
                          ? "bg-etaam-light text-etaam-primary hover:brightness-95"
                          : "bg-etaam-soft text-etaam-ink-muted hover:text-etaam-ink"
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" />
                      <span>{item.isActive ? "إيقاف" : "تفعيل"}</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setEditingItem(item);
                        setEditTitle(item.title);
                        setEditBody(item.body);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-etaam-ink bg-etaam-soft hover:bg-etaam-primary/10 hover:text-etaam-primary px-2.5 py-1.5 rounded-lg transition-colors"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>تعديل</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleDelete(item)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-etaam-danger hover:bg-etaam-danger-light px-2.5 py-1.5 rounded-lg transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>حذف</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {editingItem ? (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => !busy && setEditingItem(null)}
        >
          <form
            onSubmit={handleSaveEdit}
            onClick={(e) => e.stopPropagation()}
            className="etaam-card w-full max-w-lg p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base text-etaam-ink">تعديل الإشعار</h3>
              <button
                type="button"
                disabled={busy}
                onClick={() => setEditingItem(null)}
                className="p-1.5 rounded-lg text-etaam-ink-muted hover:bg-etaam-soft"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">عنوان الإشعار *</label>
              <input
                required
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="etaam-input"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">نص الإشعار *</label>
              <textarea
                required
                rows={3}
                value={editBody}
                onChange={(e) => setEditBody(e.target.value)}
                className="etaam-input"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setEditingItem(null)}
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
