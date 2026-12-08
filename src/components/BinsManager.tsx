"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { MapPin, Snowflake, Trash2, Plus, CheckCircle2, Pencil, X, QrCode, Search, Download } from "lucide-react";
import type { BinRecord, BinStatus } from "@/types";
import { adminFetch } from "@/lib/utils/admin-fetch";
import { exportRowsToCsv } from "@/lib/utils/csv-export";
import { BinQrStickerModal } from "./BinQrStickerModal";
import { useAdminFeedback } from "./AdminFeedbackProvider";
import { SearchableSelect } from "./SearchableSelect";

const BinsMapPicker = dynamic(
  () => import("./BinsMapPicker").then((mod) => mod.BinsMapPicker),
  {
    ssr: false,
    loading: () => (
      <div className="h-[380px] w-full rounded-2xl bg-etaam-soft/70 animate-pulse flex items-center justify-center text-xs font-semibold text-etaam-ink-muted">
        جاري تحميل خريطة الحاويات...
      </div>
    ),
  }
);

export function BinsManager({ initialBins }: { initialBins: BinRecord[] }) {
  const router = useRouter();
  const { confirm, toast } = useAdminFeedback();
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [neighborhood, setNeighborhood] = useState("");
  const [address, setAddress] = useState("");
  const [description, setDescription] = useState("");
  const [hasCooling, setHasCooling] = useState(false);
  const [latitude, setLatitude] = useState<string>("");
  const [longitude, setLongitude] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editingBin, setEditingBin] = useState<BinRecord | null>(null);
  const [qrBin, setQrBin] = useState<BinRecord | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | BinStatus>("all");
  const [coolingFilter, setCoolingFilter] = useState<"all" | "cooled" | "standard">("all");
  const [cityFilter, setCityFilter] = useState("all");

  const cities = useMemo(
    () =>
      Array.from(
        new Set(initialBins.map((b) => b.city.trim()).filter(Boolean))
      ).sort(),
    [initialBins]
  );

  const filteredBins = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return initialBins.filter((bin) => {
      if (statusFilter !== "all" && bin.status !== statusFilter) return false;
      if (coolingFilter === "cooled" && !bin.hasCooling) return false;
      if (coolingFilter === "standard" && bin.hasCooling) return false;
      if (cityFilter !== "all" && bin.city.trim() !== cityFilter) return false;
      if (!q) return true;
      return (
        bin.name.toLowerCase().includes(q) ||
        bin.city.toLowerCase().includes(q) ||
        bin.neighborhood.toLowerCase().includes(q) ||
        bin.address.toLowerCase().includes(q)
      );
    });
  }, [initialBins, searchQuery, statusFilter, coolingFilter, cityFilter]);

  function handleExportCsv() {
    exportRowsToCsv(
      "etaam-bins",
      [
        { header: "المعرف", value: (b) => b.id },
        { header: "اسم الحاوية", value: (b) => b.name },
        { header: "المدينة", value: (b) => b.city },
        { header: "الحي", value: (b) => b.neighborhood },
        { header: "العنوان", value: (b) => b.address },
        { header: "التبريد", value: (b) => (b.hasCooling ? "مبردة" : "عادية") },
        { header: "الحالة", value: (b) => b.status },
        { header: "الوجبات المتاحة", value: (b) => b.availableFoodCount },
        { header: "خط العرض", value: (b) => b.latitude },
        { header: "خط الطول", value: (b) => b.longitude },
        { header: "Geohash", value: (b) => b.geohash },
      ],
      filteredBins
    );
  }

  const parsedLat = latitude.trim() ? Number(latitude) : null;
  const parsedLng = longitude.trim() ? Number(longitude) : null;

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setBusy(true);
    try {
      await adminFetch("/api/bins", {
        method: "POST",
        body: JSON.stringify({
          name,
          city,
          neighborhood,
          address,
          description,
          hasCooling,
          latitude: Number(latitude),
          longitude: Number(longitude),
        }),
      });
      setName("");
      setAddress("");
      setDescription("");
      setLatitude("");
      setLongitude("");
      setFeedback("تمت إضافة الحاوية بنجاح وحفظ موقعها الجغرافي في Firestore.");
      setShowCreateForm(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر إضافة الحاوية");
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdateBin(
    id: string,
    patch: Record<string, unknown>
  ): Promise<boolean> {
    setError(null);
    setFeedback(null);
    setBusy(true);
    try {
      await adminFetch("/api/bins", {
        method: "PATCH",
        body: JSON.stringify({ id, ...patch }),
      });
      setFeedback("تم تحديث بيانات الحاوية بنجاح.");
      router.refresh();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر تحديث الحاوية");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteBin(id: string) {
    const confirmed = await confirm({
      title: "حذف الحاوية نهائياً؟",
      description:
        "هل أنت متأكد من حذف هذه الحاوية من قاعدة البيانات؟ لن يتمكن المستخدمون من العثور عليها بعد الحذف.",
      confirmLabel: "نعم، حذف الحاوية",
      cancelLabel: "إلغاء",
      tone: "danger",
    });
    if (!confirmed) return;
    setError(null);
    setFeedback(null);
    setBusy(true);
    try {
      await adminFetch(`/api/bins?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      setFeedback("تم حذف الحاوية من قاعدة البيانات.");
      toast.success("تم حذف الحاوية", "تمت إزالة الحاوية من قاعدة البيانات بنجاح.");
      router.refresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "تعذر حذف الحاوية";
      setError(msg);
      toast.error("تعذر حذف الحاوية", msg);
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

      {/* Map + Add Bin Form */}
      <div className="etaam-card p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="font-bold text-lg text-etaam-ink">
              توزيع الحاويات وإضافة موقع جديد
            </h2>
            <p className="text-xs text-etaam-ink-muted mt-0.5">
              انقر على أي نقطة على خريطة OpenStreetMap لتعبئة الإحداثيات تلقائياً
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="inline-flex items-center gap-1.5 text-etaam-cooling font-medium">
              <span className="h-2.5 w-2.5 rounded-full bg-etaam-cooling" />
              مبردة
            </span>
            <span className="inline-flex items-center gap-1.5 text-etaam-primary font-medium">
              <span className="h-2.5 w-2.5 rounded-full bg-etaam-primary" />
              عادية
            </span>
            <span className="inline-flex items-center gap-1.5 text-etaam-amber font-medium">
              <span className="h-2.5 w-2.5 rounded-full bg-etaam-amber" />
              الموقع المختار
            </span>
          </div>
        </div>

        <BinsMapPicker
          bins={initialBins}
          selectedLat={Number.isFinite(parsedLat) ? parsedLat : null}
          selectedLng={Number.isFinite(parsedLng) ? parsedLng : null}
          onSelectCoordinates={(lat, lng) => {
            setLatitude(String(lat));
            setLongitude(String(lng));
            setShowCreateForm(true);
          }}
        />

        {!showCreateForm ? (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2 border-t border-etaam-border/70">
            <p className="text-xs text-etaam-ink-muted">
              اضغط على زر إنشاء حاوية جديدة أو انقر على الخريطة أعلاه لتحديد الموقع وإدخال البيانات.
            </p>
            <button
              type="button"
              onClick={() => setShowCreateForm(true)}
              className="etaam-btn-primary shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>إنشاء حاوية جديدة</span>
            </button>
          </div>
        ) : (
        <form
          onSubmit={handleCreate}
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-4 border-t border-etaam-border/70"
        >
          <div>
            <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
              اسم الحاوية *
            </label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثال: حاوية مسجد الحي الشرقي"
              className="etaam-input"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
              المدينة
            </label>
            <input
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="اسم المدينة"
              className="etaam-input"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
              الحي / الحارة
            </label>
            <input
              value={neighborhood}
              onChange={(e) => setNeighborhood(e.target.value)}
              placeholder="اسم الحي"
              className="etaam-input"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
              العنوان النصي
            </label>
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="الشارع أو التقاطع"
              className="etaam-input"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
              خط العرض (Latitude) *
            </label>
            <input
              required
              type="number"
              step="any"
              value={latitude}
              onChange={(e) => setLatitude(e.target.value)}
              placeholder="انقر الخريطة للتحديد"
              className="etaam-input font-mono tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
              خط الطول (Longitude) *
            </label>
            <input
              required
              type="number"
              step="any"
              value={longitude}
              onChange={(e) => setLongitude(e.target.value)}
              placeholder="انقر الخريطة للتحديد"
              className="etaam-input font-mono tabular-nums"
            />
          </div>

          <div className="md:col-span-2 lg:col-span-3">
            <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
              وصف معلم قريب لتسهيل الوصول
            </label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="مثال: بجوار البوابة الشرقية للمسجد، مظللة وسهلة الوصول"
              className="etaam-input"
            />
          </div>

          <div className="md:col-span-2 lg:col-span-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pt-2">
            <label className="inline-flex items-center gap-2.5 text-sm font-medium text-etaam-ink cursor-pointer select-none">
              <input
                type="checkbox"
                checked={hasCooling}
                onChange={(e) => setHasCooling(e.target.checked)}
                className="h-4 w-4 rounded border-etaam-border text-etaam-cooling focus:ring-etaam-cooling"
              />
              <Snowflake className="h-4 w-4 text-etaam-cooling" />
              <span>حاوية مبردة / ثلاجة (تسمح بالوجبات المطبوخة والألبان)</span>
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="etaam-btn-secondary"
              >
                <X className="h-4 w-4" />
                <span>إلغاء</span>
              </button>
              <button type="submit" disabled={busy} className="etaam-btn-primary">
                <Plus className="h-4 w-4" />
                <span>{busy ? "جاري الحفظ..." : "إضافة الحاوية"}</span>
              </button>
            </div>
          </div>
        </form>
        )}
      </div>

      {/* Live Bins Table */}
      <div className="etaam-card overflow-hidden">
        <div className="px-6 py-4 border-b border-etaam-border/70 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-etaam-primary" />
              <h3 className="font-bold text-sm text-etaam-ink">
                قائمة الحاويات المسجلة ({filteredBins.length} من {initialBins.length})
              </h3>
            </div>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredBins.length === 0}
              className="etaam-btn-secondary py-1.5 px-3 text-xs"
            >
              <Download className="h-3.5 w-3.5" />
              <span>تصدير CSV ({filteredBins.length})</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
            <div className="lg:col-span-5 relative">
              <Search className="h-4 w-4 text-etaam-ink-muted absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="بحث باسم الحاوية، المدينة، الحي، أو العنوان..."
                className="etaam-input pr-9 py-2 text-xs"
              />
            </div>
            <div className="lg:col-span-2">
              <SearchableSelect
                size="sm"
                value={statusFilter}
                onChange={(val) => setStatusFilter(val as "all" | BinStatus)}
                options={[
                  { value: "all", label: "كل الحالات" },
                  { value: "active", label: "نشطة" },
                  { value: "maintenance", label: "صيانة" },
                  { value: "inactive", label: "معطلة" },
                ]}
                ariaLabel="تصفية بحالة الحاوية"
              />
            </div>
            <div className="lg:col-span-2">
              <SearchableSelect
                size="sm"
                value={coolingFilter}
                onChange={(val) =>
                  setCoolingFilter(val as "all" | "cooled" | "standard")
                }
                options={[
                  { value: "all", label: "كل الأنواع" },
                  { value: "cooled", label: "مبردة" },
                  { value: "standard", label: "عادية" },
                ]}
                ariaLabel="تصفية بنوع التبريد"
              />
            </div>
            <div className="lg:col-span-3">
              <SearchableSelect
                size="sm"
                value={cityFilter}
                onChange={setCityFilter}
                options={[
                  { value: "all", label: "كل المدن" },
                  ...cities.map((c) => ({ value: c, label: c })),
                ]}
                ariaLabel="تصفية بالمدينة"
              />
            </div>
          </div>
        </div>

        {filteredBins.length === 0 ? (
          <div className="p-12 text-center text-sm text-etaam-ink-muted">
            {initialBins.length === 0
              ? "لا توجد حاويات مسجلة في Firestore بعد. أضف أول حاوية من الخريطة أعلاه."
              : "لا توجد حاويات مطابقة للفلاتر المحددة."}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-etaam-soft/60 border-b border-etaam-border text-xs font-semibold text-etaam-ink-muted">
                <tr>
                  <th className="py-3.5 px-5">اسم الحاوية</th>
                  <th className="py-3.5 px-4">المدينة / الحي</th>
                  <th className="py-3.5 px-4">التبريد</th>
                  <th className="py-3.5 px-4">الإحداثيات</th>
                  <th className="py-3.5 px-4">المتاح</th>
                  <th className="py-3.5 px-4">الحالة</th>
                  <th className="py-3.5 px-5">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-etaam-border/60">
                {filteredBins.map((bin) => (
                  <tr
                    key={bin.id}
                    className="hover:bg-etaam-canvas/50 transition-colors"
                  >
                    <td className="py-3.5 px-5 font-semibold text-etaam-ink">
                      {bin.name}
                    </td>
                    <td className="py-3.5 px-4 text-etaam-ink-muted">
                      {bin.city} {bin.neighborhood ? `— ${bin.neighborhood}` : ""}
                    </td>
                    <td className="py-3.5 px-4">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          handleUpdateBin(bin.id, { hasCooling: !bin.hasCooling })
                        }
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold transition-all active:scale-95 ${
                          bin.hasCooling
                            ? "bg-etaam-cooling-light text-etaam-cooling"
                            : "bg-etaam-soft text-etaam-ink-muted"
                        }`}
                      >
                        {bin.hasCooling ? (
                          <>
                            <Snowflake className="h-3 w-3" />
                            <span>مبردة</span>
                          </>
                        ) : (
                          <span>عادية</span>
                        )}
                      </button>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-etaam-ink-muted tabular-nums">
                      {bin.latitude.toFixed(4)}, {bin.longitude.toFixed(4)}
                    </td>
                    <td className="py-3.5 px-4 font-bold text-etaam-primary tabular-nums">
                      {bin.availableFoodCount}
                    </td>
                    <td className="py-3.5 px-4">
                      <SearchableSelect
                        size="sm"
                        disabled={busy}
                        value={bin.status}
                        onChange={(val) =>
                          handleUpdateBin(bin.id, { status: val })
                        }
                        options={[
                          { value: "active", label: "نشطة" },
                          { value: "maintenance", label: "صيانة" },
                          { value: "inactive", label: "متوقفة" },
                        ]}
                        className="w-28"
                        ariaLabel="حالة الحاوية"
                      />
                    </td>
                    <td className="py-3.5 px-5">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setQrBin(bin)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-etaam-indigo hover:bg-indigo-500/10 px-2.5 py-1 rounded-lg transition-colors"
                          title="طباعة ملصق QR للحاوية"
                        >
                          <QrCode className="h-3.5 w-3.5" />
                          <span>ملصق QR</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setEditingBin(bin)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-etaam-primary hover:bg-etaam-light px-2.5 py-1 rounded-lg transition-colors"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>تعديل</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDeleteBin(bin.id)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-etaam-danger hover:bg-etaam-danger-light px-2.5 py-1 rounded-lg transition-colors"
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
      </div>

      {/* Edit Bin Modal */}
      {qrBin ? (
        <BinQrStickerModal bin={qrBin} onClose={() => setQrBin(null)} />
      ) : null}

      {editingBin ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-etaam-ink/40 backdrop-blur-[2px] p-4">
          <div className="etaam-card w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base text-etaam-ink">
                تعديل بيانات الحاوية
              </h3>
              <button
                type="button"
                onClick={() => setEditingBin(null)}
                className="p-1.5 rounded-lg text-etaam-ink-muted hover:bg-etaam-soft"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const ok = await handleUpdateBin(editingBin.id, {
                  name: editingBin.name,
                  city: editingBin.city,
                  neighborhood: editingBin.neighborhood,
                  address: editingBin.address,
                  description: editingBin.description,
                  latitude: editingBin.latitude,
                  longitude: editingBin.longitude,
                  hasCooling: editingBin.hasCooling,
                  status: editingBin.status,
                });
                if (ok) {
                  setEditingBin(null);
                }
              }}
              className="grid grid-cols-1 sm:grid-cols-2 gap-3.5"
            >
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">
                  اسم الحاوية *
                </label>
                <input
                  required
                  value={editingBin.name}
                  onChange={(e) =>
                    setEditingBin({ ...editingBin, name: e.target.value })
                  }
                  className="etaam-input"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">المدينة</label>
                <input
                  value={editingBin.city}
                  onChange={(e) =>
                    setEditingBin({ ...editingBin, city: e.target.value })
                  }
                  className="etaam-input"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">الحي</label>
                <input
                  value={editingBin.neighborhood}
                  onChange={(e) =>
                    setEditingBin({
                      ...editingBin,
                      neighborhood: e.target.value,
                    })
                  }
                  className="etaam-input"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">العنوان</label>
                <input
                  value={editingBin.address}
                  onChange={(e) =>
                    setEditingBin({ ...editingBin, address: e.target.value })
                  }
                  className="etaam-input"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">الوصف</label>
                <input
                  value={editingBin.description}
                  onChange={(e) =>
                    setEditingBin({
                      ...editingBin,
                      description: e.target.value,
                    })
                  }
                  className="etaam-input"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  خط العرض
                </label>
                <input
                  type="number"
                  step="any"
                  required
                  value={editingBin.latitude}
                  onChange={(e) =>
                    setEditingBin({
                      ...editingBin,
                      latitude: Number(e.target.value),
                    })
                  }
                  className="etaam-input font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  خط الطول
                </label>
                <input
                  type="number"
                  step="any"
                  required
                  value={editingBin.longitude}
                  onChange={(e) =>
                    setEditingBin({
                      ...editingBin,
                      longitude: Number(e.target.value),
                    })
                  }
                  className="etaam-input font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">الحالة</label>
                <SearchableSelect
                  value={editingBin.status}
                  onChange={(val) =>
                    setEditingBin({
                      ...editingBin,
                      status: val as BinStatus,
                    })
                  }
                  options={[
                    { value: "active", label: "نشطة" },
                    { value: "maintenance", label: "صيانة" },
                    { value: "inactive", label: "متوقفة" },
                  ]}
                  ariaLabel="حالة الحاوية"
                />
              </div>
              <div className="flex items-end pb-2">
                <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingBin.hasCooling}
                    onChange={(e) =>
                      setEditingBin({
                        ...editingBin,
                        hasCooling: e.target.checked,
                      })
                    }
                  />
                  <span>حاوية مبردة ❄️</span>
                </label>
              </div>
              <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingBin(null)}
                  className="etaam-btn-secondary"
                >
                  إلغاء
                </button>
                <button type="submit" disabled={busy} className="etaam-btn-primary">
                  {busy ? "جاري الحفظ..." : "حفظ التعديلات"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
