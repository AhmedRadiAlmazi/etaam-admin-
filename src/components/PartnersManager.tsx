"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BadgeCheck,
  Clock,
  MapPin,
  Plus,
  Search,
  Store,
  Trash2,
  CheckCircle2,
  Phone,
  Edit3,
  X,
  Download,
} from "lucide-react";
import { adminFetch } from "@/lib/utils/admin-fetch";
import { exportRowsToCsv } from "@/lib/utils/csv-export";
import { useAdminFeedback } from "./AdminFeedbackProvider";
import { SearchableSelect } from "./SearchableSelect";
import {
  PARTNER_TYPE_LABELS_AR,
  type BinRecord,
  type PartnerRecord,
  type PartnerType,
} from "@/types";

export function PartnersManager({
  partners,
  bins,
}: {
  partners: PartnerRecord[];
  bins: BinRecord[];
}) {
  const router = useRouter();
  const { confirm, toast } = useAdminFeedback();

  const [name, setName] = useState("");
  const [type, setType] = useState<PartnerType>("bakery");
  const [city, setCity] = useState("");
  const [neighborhood, setNeighborhood] = useState("");
  const [binId, setBinId] = useState("");
  const [dailyScheduleAr, setDailyScheduleAr] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [isVerified, setIsVerified] = useState(true);

  const [editing, setEditing] = useState<PartnerRecord | null>(null);
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [verifiedFilter, setVerifiedFilter] = useState<"all" | "verified" | "unverified">("all");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return partners.filter((p) => {
      if (typeFilter !== "all" && p.type !== typeFilter) return false;
      if (statusFilter === "active" && !p.isActive) return false;
      if (statusFilter === "inactive" && p.isActive) return false;
      if (verifiedFilter === "verified" && !p.isVerified) return false;
      if (verifiedFilter === "unverified" && p.isVerified) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.neighborhood.toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q) ||
        p.dailyScheduleAr.toLowerCase().includes(q) ||
        p.binName.toLowerCase().includes(q)
      );
    });
  }, [partners, query, typeFilter, statusFilter, verifiedFilter]);

  const verifiedCount = partners.filter((p) => p.isVerified && p.isActive).length;

  function handleExportCsv() {
    exportRowsToCsv(
      "etaam-partners",
      [
        { header: "المعرف", value: (p) => p.id },
        { header: "اسم الشريك", value: (p) => p.name },
        { header: "النوع", value: (p) => PARTNER_TYPE_LABELS_AR[p.type] ?? p.type },
        { header: "المدينة", value: (p) => p.city },
        { header: "الحي", value: (p) => p.neighborhood },
        { header: "الحاوية المرتبطة", value: (p) => p.binName },
        { header: "جدول الإيداع اليومي", value: (p) => p.dailyScheduleAr },
        { header: "الهاتف", value: (p) => p.phone },
        { header: "موثّق", value: (p) => (p.isVerified ? "نعم" : "لا") },
        { header: "الحالة", value: (p) => (p.isActive ? "نشط" : "متوقف") },
      ],
      filtered
    );
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setBusy(true);
    try {
      await adminFetch("/api/partners", {
        method: "POST",
        body: JSON.stringify({
          name,
          type,
          city,
          neighborhood,
          binId: binId || null,
          dailyScheduleAr,
          phone,
          notes,
          isVerified,
        }),
      });
      setName("");
      setCity("");
      setNeighborhood("");
      setBinId("");
      setDailyScheduleAr("");
      setPhone("");
      setNotes("");
      setIsVerified(true);
      setFeedback("تمت إضافة الشريك بنجاح وحفظ جدول الإيداع اليومي.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر إضافة الشريك");
    } finally {
      setBusy(false);
    }
  }

  async function handlePatch(
    id: string,
    patch: Record<string, unknown>
  ): Promise<boolean> {
    setError(null);
    setFeedback(null);
    setBusy(true);
    try {
      await adminFetch("/api/partners", {
        method: "PATCH",
        body: JSON.stringify({ id, ...patch }),
      });
      setFeedback("تم تحديث بيانات الشريك بنجاح.");
      router.refresh();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر تحديث بيانات الشريك");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(partner: PartnerRecord) {
    const confirmed = await confirm({
      title: `حذف الشريك «${partner.name}»؟`,
      description:
        "سيتم إزالة بيانات هذا الشريك وشارة التوثيق المرتبطة به نهائياً من النظام.",
      confirmLabel: "نعم، حذف الشريك",
      cancelLabel: "تراجع",
      tone: "danger",
    });
    if (!confirmed) return;
    setError(null);
    setFeedback(null);
    setBusy(true);
    try {
      await adminFetch(`/api/partners?id=${encodeURIComponent(partner.id)}`, {
        method: "DELETE",
      });
      setFeedback("تم حذف الشريك.");
      toast.success("تم حذف الشريك", `تم حذف «${partner.name}» بنجاح.`);
      router.refresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "تعذر حذف الشريك";
      setError(msg);
      toast.error("تعذر حذف الشريك", msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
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

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="etaam-card p-5">
          <p className="text-xs font-bold text-etaam-ink-muted">إجمالي الشركاء</p>
          <p className="font-display text-3xl font-black text-etaam-ink mt-1.5 tabular-nums">
            {partners.length}
          </p>
        </div>
        <div className="etaam-card p-5">
          <p className="text-xs font-bold text-etaam-ink-muted">
            الشركاء الموثّقون النشطون
          </p>
          <p className="font-display text-3xl font-black text-etaam-primary mt-1.5 tabular-nums">
            {verifiedCount}
          </p>
        </div>
        <div className="etaam-card p-5">
          <p className="text-xs font-bold text-etaam-ink-muted">
            مرتبطون بجدول إيداع يومي
          </p>
          <p className="font-display text-3xl font-black text-etaam-indigo mt-1.5 tabular-nums">
            {partners.filter((p) => p.dailyScheduleAr.trim().length > 0).length}
          </p>
        </div>
      </div>

      {/* Add Partner Form */}
      <div className="etaam-card p-6">
        <h2 className="font-bold text-lg text-etaam-ink mb-1">
          إضافة شريك جديد (مطعم / مخبز / أسرة منتجة)
        </h2>
        <p className="text-xs text-etaam-ink-muted mb-5">
          تُستخدم هذه البيانات لمنح شارة «شريك موثّق» وعرض الموعد اليومي المتوقع
          لتوفر الفائض.
        </p>

        <form
          onSubmit={handleCreate}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
        >
          <div>
            <label className="block text-xs font-semibold mb-1.5">
              اسم الشريك *
            </label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثال: مخبز الأمل"
              className="etaam-input"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">النوع</label>
            <SearchableSelect
              value={type}
              onChange={(val) => setType(val as PartnerType)}
              options={(Object.keys(PARTNER_TYPE_LABELS_AR) as PartnerType[]).map(
                (k) => ({ value: k, label: PARTNER_TYPE_LABELS_AR[k] })
              )}
              ariaLabel="نوع الشريك"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">
              جدول الإيداع اليومي المتوقع
            </label>
            <input
              value={dailyScheduleAr}
              onChange={(e) => setDailyScheduleAr(e.target.value)}
              placeholder="مثال: يودع يومياً 10:00 مساءً"
              className="etaam-input"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">المدينة</label>
            <input
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="مثال: صنعاء"
              className="etaam-input"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">الحي</label>
            <input
              value={neighborhood}
              onChange={(e) => setNeighborhood(e.target.value)}
              placeholder="مثال: حي حدة"
              className="etaam-input"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">
              الحاوية المرتبطة (اختياري)
            </label>
            <SearchableSelect
              value={binId}
              onChange={setBinId}
              options={[
                { value: "", label: "بدون ربط بحاوية محددة" },
                ...bins.map((b) => ({
                  value: b.id,
                  label: `${b.name}${b.neighborhood ? ` — ${b.neighborhood}` : ""}`,
                  keywords: `${b.name} ${b.city} ${b.neighborhood}`,
                })),
              ]}
              ariaLabel="الحاوية المرتبطة"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">
              رقم التواصل (داخلي للإدارة)
            </label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="77xxxxxxx"
              className="etaam-input"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold mb-1.5">
              ملاحظات إضافية
            </label>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="نوع الفائض المعتاد (مخبوزات، وجبات مطبوخة مغلفة...)"
              className="etaam-input"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap items-center justify-between gap-4 pt-2">
            <label className="inline-flex items-center gap-2 text-sm font-semibold text-etaam-ink cursor-pointer">
              <input
                type="checkbox"
                checked={isVerified}
                onChange={(e) => setIsVerified(e.target.checked)}
                className="h-4 w-4 accent-etaam-primary rounded"
              />
              <span>منح شارة «شريك موثّق» فوراً</span>
            </label>

            <button
              type="submit"
              disabled={busy}
              className="etaam-btn-primary"
            >
              <Plus className="h-4 w-4" />
              <span>{busy ? "جاري الحفظ..." : "إضافة الشريك"}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Partners Directory */}
      <div className="etaam-card p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-center">
          <div className="lg:col-span-4 relative">
            <Search className="h-4 w-4 text-etaam-ink-muted absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ابحث باسم الشريك، الحي، أو موعد الإيداع..."
              className="etaam-input pr-10"
            />
          </div>
          <div className="lg:col-span-2">
            <SearchableSelect
              value={typeFilter}
              onChange={setTypeFilter}
              options={[
                { value: "all", label: "جميع الأنواع" },
                ...(Object.keys(PARTNER_TYPE_LABELS_AR) as PartnerType[]).map(
                  (k) => ({ value: k, label: PARTNER_TYPE_LABELS_AR[k] })
                ),
              ]}
              ariaLabel="تصفية بنوع الشريك"
            />
          </div>
          <div className="lg:col-span-2">
            <SearchableSelect
              value={statusFilter}
              onChange={(val) =>
                setStatusFilter(val as "all" | "active" | "inactive")
              }
              options={[
                { value: "all", label: "كل الحالات" },
                { value: "active", label: "نشط" },
                { value: "inactive", label: "متوقف" },
              ]}
              ariaLabel="تصفية بحالة الشريك"
            />
          </div>
          <div className="lg:col-span-2">
            <SearchableSelect
              value={verifiedFilter}
              onChange={(val) =>
                setVerifiedFilter(val as "all" | "verified" | "unverified")
              }
              options={[
                { value: "all", label: "كل التوثيق" },
                { value: "verified", label: "موثّق فقط" },
                { value: "unverified", label: "غير موثّق" },
              ]}
              ariaLabel="تصفية بحالة التوثيق"
            />
          </div>
          <div className="lg:col-span-2 flex justify-end">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filtered.length === 0}
              className="etaam-btn-secondary w-full justify-center shrink-0"
            >
              <Download className="h-4 w-4" />
              <span>CSV ({filtered.length})</span>
            </button>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="text-center py-10 text-sm text-etaam-ink-muted">
            لا يوجد شركاء مسجلون مطابقون للبحث حالياً.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filtered.map((partner) => (
              <div
                key={partner.id}
                className={`rounded-2xl border p-5 transition-all ${
                  partner.isActive
                    ? "border-etaam-border bg-etaam-canvas/40"
                    : "border-etaam-border/50 bg-etaam-canvas/20 opacity-65"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="h-11 w-11 rounded-2xl bg-etaam-light text-etaam-primary flex items-center justify-center shrink-0">
                      <Store className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-etaam-ink truncate">
                          {partner.name}
                        </h3>
                        {partner.isVerified ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                            <BadgeCheck className="h-3.5 w-3.5" />
                            <span>شريك موثّق</span>
                          </span>
                        ) : null}
                      </div>
                      <p className="text-xs text-etaam-ink-muted mt-0.5">
                        {PARTNER_TYPE_LABELS_AR[partner.type]}
                        {partner.neighborhood || partner.city
                          ? ` • ${[partner.neighborhood, partner.city].filter(Boolean).join(" — ")}`
                          : ""}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setEditing(partner)}
                      title="تعديل"
                      className="p-2 rounded-xl text-etaam-ink-muted hover:text-etaam-ink hover:bg-etaam-soft"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(partner)}
                      title="حذف"
                      className="p-2 rounded-xl text-etaam-danger hover:bg-etaam-danger-light"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-4 space-y-2 text-xs">
                  {partner.dailyScheduleAr ? (
                    <div className="flex items-center gap-2 text-etaam-primary font-bold bg-etaam-light/70 rounded-xl px-3 py-2">
                      <Clock className="h-3.5 w-3.5 shrink-0" />
                      <span>{partner.dailyScheduleAr}</span>
                    </div>
                  ) : null}
                  {partner.binName ? (
                    <p className="flex items-center gap-1.5 text-etaam-ink-muted">
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      <span>الحاوية المرتبطة: {partner.binName}</span>
                    </p>
                  ) : null}
                  {partner.phone ? (
                    <p className="flex items-center gap-1.5 text-etaam-ink-muted">
                      <Phone className="h-3.5 w-3.5 shrink-0" />
                      <span dir="ltr">{partner.phone}</span>
                    </p>
                  ) : null}
                  {partner.notes ? (
                    <p className="text-etaam-ink-muted leading-relaxed">
                      {partner.notes}
                    </p>
                  ) : null}
                </div>

                <div className="mt-4 pt-3 border-t border-etaam-border/60 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      handlePatch(partner.id, { isVerified: !partner.isVerified })
                    }
                    className="text-xs font-bold text-etaam-primary hover:underline"
                  >
                    {partner.isVerified ? "إزالة شارة التوثيق" : "منح شارة التوثيق"}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      handlePatch(partner.id, { isActive: !partner.isActive })
                    }
                    className="text-xs font-semibold text-etaam-ink-muted hover:text-etaam-ink"
                  >
                    {partner.isActive ? "تعطيل مؤقت" : "إعادة تفعيل"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Edit Partner Modal */}
      {editing ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="etaam-card w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-lg text-etaam-ink">
                تعديل بيانات الشريك
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1.5 rounded-lg text-etaam-ink-muted hover:bg-etaam-soft"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const ok = await handlePatch(editing.id, {
                  name: editing.name,
                  type: editing.type,
                  city: editing.city,
                  neighborhood: editing.neighborhood,
                  binId: editing.binId,
                  dailyScheduleAr: editing.dailyScheduleAr,
                  phone: editing.phone,
                  notes: editing.notes,
                  isVerified: editing.isVerified,
                });
                if (ok) setEditing(null);
              }}
              className="grid grid-cols-1 sm:grid-cols-2 gap-3.5"
            >
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">الاسم *</label>
                <input
                  required
                  value={editing.name}
                  onChange={(e) =>
                    setEditing({ ...editing, name: e.target.value })
                  }
                  className="etaam-input"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">النوع</label>
                <SearchableSelect
                  value={editing.type}
                  onChange={(val) =>
                    setEditing({
                      ...editing,
                      type: val as PartnerType,
                    })
                  }
                  options={(Object.keys(PARTNER_TYPE_LABELS_AR) as PartnerType[]).map(
                    (k) => ({ value: k, label: PARTNER_TYPE_LABELS_AR[k] })
                  )}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  الحاوية المرتبطة
                </label>
                <SearchableSelect
                  value={editing.binId ?? ""}
                  onChange={(val) =>
                    setEditing({ ...editing, binId: val || null })
                  }
                  options={[
                    { value: "", label: "بدون ربط" },
                    ...bins.map((b) => ({
                      value: b.id,
                      label: b.name,
                      keywords: `${b.name} ${b.city} ${b.neighborhood}`,
                    })),
                  ]}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">
                  جدول الإيداع اليومي
                </label>
                <input
                  value={editing.dailyScheduleAr}
                  onChange={(e) =>
                    setEditing({ ...editing, dailyScheduleAr: e.target.value })
                  }
                  className="etaam-input"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">المدينة</label>
                <input
                  value={editing.city}
                  onChange={(e) =>
                    setEditing({ ...editing, city: e.target.value })
                  }
                  className="etaam-input"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">الحي</label>
                <input
                  value={editing.neighborhood}
                  onChange={(e) =>
                    setEditing({ ...editing, neighborhood: e.target.value })
                  }
                  className="etaam-input"
                />
              </div>
              <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="etaam-btn-secondary"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="etaam-btn-primary"
                >
                  حفظ التعديلات
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
