"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Megaphone, Plus, Trash2, CheckCircle2, X, Search, Download, Pencil, Power, Upload, Loader2 } from "lucide-react";
import type { BannerRecord } from "@/types";
import { adminFetch } from "@/lib/utils/admin-fetch";
import { exportRowsToCsv } from "@/lib/utils/csv-export";
import { uploadAdminBannerToR2 } from "@/lib/utils/r2-browser-upload";
import { SearchableSelect } from "./SearchableSelect";
import { useAdminFeedback } from "./AdminFeedbackProvider";

const THEME_LABELS: Record<BannerRecord["colorTheme"], string> = {
  emerald: "أخضر إطعام",
  cyan: "أزرق التبريد",
  amber: "عنبر الضيافة",
};

const THEME_GRADIENTS: Record<BannerRecord["colorTheme"], string> = {
  emerald: "from-[#156343] to-[#0E462F]",
  cyan: "from-[#0E7490] to-[#164E63]",
  amber: "from-[#B86B1A] to-[#7C2D12]",
};

export function BannersManager({
  initialBanners,
}: {
  initialBanners: BannerRecord[];
}) {
  const router = useRouter();
  const { confirm, toast } = useAdminFeedback();
  const [bannerMode, setBannerMode] = useState<"text" | "image">("text");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [badge, setBadge] = useState("");
  const [colorTheme, setColorTheme] =
    useState<BannerRecord["colorTheme"]>("emerald");
  const [imageUrl, setImageUrl] = useState("");
  const [imagePath, setImagePath] = useState("");
  const [uploadId, setUploadId] = useState("");
  const [uploadingCreate, setUploadingCreate] = useState(false);
  const [sortOrder, setSortOrder] = useState("1");
  const [busy, setBusy] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingBanner, setEditingBanner] = useState<BannerRecord | null>(null);
  const [editBannerMode, setEditBannerMode] = useState<"text" | "image">("text");
  const [editTitle, setEditTitle] = useState("");
  const [editBody, setEditBody] = useState("");
  const [editBadge, setEditBadge] = useState("");
  const [editColorTheme, setEditColorTheme] =
    useState<BannerRecord["colorTheme"]>("emerald");
  const [editImageUrl, setEditImageUrl] = useState("");
  const [editImagePath, setEditImagePath] = useState("");
  const [editUploadId, setEditUploadId] = useState("");
  const [uploadingEdit, setUploadingEdit] = useState(false);
  const [editSortOrder, setEditSortOrder] = useState("1");
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [themeFilter, setThemeFilter] = useState<"all" | BannerRecord["colorTheme"]>("all");

  const filteredBanners = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return initialBanners.filter((b) => {
      if (statusFilter === "active" && !b.isActive) return false;
      if (statusFilter === "inactive" && b.isActive) return false;
      if (themeFilter !== "all" && b.colorTheme !== themeFilter) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.body.toLowerCase().includes(q) ||
        b.badge.toLowerCase().includes(q)
      );
    });
  }, [initialBanners, searchQuery, statusFilter, themeFilter]);

  function handleExportCsv() {
    exportRowsToCsv(
      "etaam-banners",
      [
        { header: "المعرف", value: (b) => b.id },
        { header: "العنوان", value: (b) => b.title },
        { header: "النص", value: (b) => b.body },
        { header: "الشارة", value: (b) => b.badge },
        { header: "النمط", value: (b) => THEME_LABELS[b.colorTheme] },
        { header: "الترتيب", value: (b) => b.sortOrder },
        { header: "الحالة", value: (b) => (b.isActive ? "مفعّل" : "مخفي") },
      ],
      filteredBanners
    );
  }

  async function handleBannerFileUpload(
    file: File | undefined,
    mode: "create" | "edit"
  ) {
    if (!file) return;
    setError(null);
    if (mode === "create") setUploadingCreate(true);
    else setUploadingEdit(true);
    try {
      const uploaded = await uploadAdminBannerToR2(file);
      if (mode === "create") {
        setImageUrl(uploaded.imageUrl);
        setImagePath(uploaded.imagePath);
        setUploadId(uploaded.uploadId);
      } else {
        setEditImageUrl(uploaded.imageUrl);
        setEditImagePath(uploaded.imagePath);
        setEditUploadId(uploaded.uploadId);
      }
      toast.success("تم رفع الصورة", "تم رفع صورة البنر بنجاح على Cloudflare R2.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر رفع صورة البنر");
    } finally {
      if (mode === "create") setUploadingCreate(false);
      else setUploadingEdit(false);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);

    if (bannerMode === "image" && !imageUrl.trim()) {
      setError("يرجى رفع صورة أو لصق رابط الصورة للبنر.");
      return;
    }

    setBusy(true);
    try {
      await adminFetch("/api/banners", {
        method: "POST",
        body: JSON.stringify(
          bannerMode === "image"
            ? {
                title: "",
                body: "",
                badge: "",
                colorTheme: "emerald",
                imageUrl,
                imagePath,
                uploadId,
                sortOrder: Number(sortOrder),
              }
            : {
                title,
                body,
                badge,
                colorTheme,
                imageUrl: "",
                imagePath: "",
                uploadId: "",
                sortOrder: Number(sortOrder),
              }
        ),
      });
      setTitle("");
      setBody("");
      setBadge("");
      setImageUrl("");
      setImagePath("");
      setUploadId("");
      setBannerMode("text");
      setFeedback("تمت إضافة البنر الإعلاني بنجاح وسيظهر متحركاً في التطبيق.");
      setShowCreateForm(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر إضافة البنر");
    } finally {
      setBusy(false);
    }
  }

  function openEditModal(b: BannerRecord) {
    setError(null);
    setFeedback(null);
    setEditingBanner(b);
    setEditBannerMode(b.imageUrl ? "image" : "text");
    setEditTitle(b.title);
    setEditBody(b.body);
    setEditBadge(b.badge);
    setEditColorTheme(b.colorTheme);
    setEditImageUrl(b.imageUrl);
    setEditImagePath("");
    setEditUploadId("");
    setEditSortOrder(String(b.sortOrder));
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingBanner) return;
    setError(null);
    setFeedback(null);

    if (editBannerMode === "image" && !editImageUrl.trim()) {
      setError("يرجى رفع صورة أو لصق رابط الصورة للبنر.");
      return;
    }

    setBusy(true);
    try {
      await adminFetch("/api/banners", {
        method: "PATCH",
        body: JSON.stringify(
          editBannerMode === "image"
            ? {
                id: editingBanner.id,
                title: "",
                body: "",
                badge: "",
                colorTheme: editColorTheme,
                imageUrl: editImageUrl,
                ...(editImagePath ? { imagePath: editImagePath } : {}),
                ...(editUploadId ? { uploadId: editUploadId } : {}),
                sortOrder: Number(editSortOrder),
              }
            : {
                id: editingBanner.id,
                title: editTitle,
                body: editBody,
                badge: editBadge,
                colorTheme: editColorTheme,
                imageUrl: "",
                imagePath: "",
                sortOrder: Number(editSortOrder),
              }
        ),
      });
      setEditingBanner(null);
      setFeedback("تم تعديل البنر بنجاح وسيظهر التحديث فوراً في التطبيق.");
      toast.success("تم التعديل", "تم حفظ تعديلات البنر الإعلاني.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر تعديل البنر");
    } finally {
      setBusy(false);
    }
  }

  async function handleToggle(id: string, isActive: boolean) {
    setError(null);
    setBusy(true);
    try {
      await adminFetch("/api/banners", {
        method: "PATCH",
        body: JSON.stringify({ id, isActive }),
      });
      toast.success(
        isActive ? "تم التفعيل" : "تم الإيقاف",
        isActive ? "تم تفعيل البنر في التطبيق." : "تم إخفاء البنر فوراً من التطبيق."
      );
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر تحديث البنر");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(b: BannerRecord) {
    const ok = await confirm({
      title: `حذف البنر «${b.title}»؟`,
      description: "سيتم حذف هذا البنر نهائياً وإزالته فوراً من شاشة التطبيق.",
      confirmLabel: "نعم، حذف البنر",
      cancelLabel: "إلغاء",
      tone: "danger",
    });
    if (!ok) return;
    setError(null);
    setBusy(true);
    try {
      await adminFetch(`/api/banners?id=${encodeURIComponent(b.id)}`, {
        method: "DELETE",
      });
      toast.success("تم الحذف", "تم حذف البنر نهائياً من التطبيق.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر حذف البنر");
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
              البنرات الإعلانية في التطبيق ({initialBanners.length})
            </h2>
            <p className="text-xs text-etaam-ink-muted mt-0.5">
              تظهر البنرات المفعّلة تلقائياً في الشاشة الرئيسية لتطبيق إطعام مع حركة انسيابية جذابة
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredBanners.length === 0}
              className="etaam-btn-secondary"
            >
              <Download className="h-4 w-4" />
              <span>تصدير CSV ({filteredBanners.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setShowCreateForm(true)}
              className="etaam-btn-primary"
            >
              <Plus className="h-4 w-4" />
              <span>إنشاء بنر إعلاني</span>
            </button>
          </div>
        </div>
      ) : (
        <form
          onSubmit={handleCreate}
          className="etaam-card p-6 grid grid-cols-1 md:grid-cols-2 gap-4"
        >
          <div className="md:col-span-2 flex items-start justify-between gap-3">
            <div>
              <h2 className="font-bold text-lg text-etaam-ink">
                إضافة بنر إعلاني جديد للتطبيق
              </h2>
              <p className="text-xs text-etaam-ink-muted mt-0.5">
                تظهر البنرات المفعّلة تلقائياً في الشاشة الرئيسية لتطبيق إطعام مع حركة انسيابية جذابة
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

        <div className="md:col-span-2 flex gap-2 p-1 rounded-xl bg-etaam-soft w-fit">
          <button
            type="button"
            onClick={() => setBannerMode("text")}
            className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
              bannerMode === "text"
                ? "bg-etaam-primary text-white shadow-sm"
                : "text-etaam-ink-muted hover:text-etaam-ink"
            }`}
          >
            بنر نصي ملون
          </button>
          <button
            type="button"
            onClick={() => setBannerMode("image")}
            className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
              bannerMode === "image"
                ? "bg-etaam-primary text-white shadow-sm"
                : "text-etaam-ink-muted hover:text-etaam-ink"
            }`}
          >
            بنر صورة فقط
          </button>
        </div>

        {bannerMode === "text" ? (
          <>
            <div>
              <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
                عنوان البنر *
              </label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="مثال: افتتاح ثلاجة حي حدة الجديدة"
                className="etaam-input"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
                شارة صغيرة (اختياري)
              </label>
              <input
                value={badge}
                onChange={(e) => setBadge(e.target.value)}
                placeholder="مثال: جديد / مبادرة الحي"
                className="etaam-input"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
                نص الإعلان *
              </label>
              <textarea
                required
                rows={2}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="اكتب نصاً مختصراً وواضحاً يظهر داخل البنر..."
                className="etaam-input"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
                لون البنر
              </label>
              <SearchableSelect
                value={colorTheme}
                onChange={(val) =>
                  setColorTheme(val as BannerRecord["colorTheme"])
                }
                options={[
                  { value: "emerald", label: THEME_LABELS.emerald },
                  { value: "cyan", label: THEME_LABELS.cyan },
                  { value: "amber", label: THEME_LABELS.amber },
                ]}
                ariaLabel="لون البنر"
              />
            </div>
          </>
        ) : (
          <div className="md:col-span-2 space-y-2">
            <label className="block text-xs font-semibold text-etaam-ink">
              صورة البنر * (تُعرض الصورة كاملة بدون أي نصوص أو ألوان فوقها)
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <label className="etaam-btn-secondary cursor-pointer inline-flex items-center gap-1.5">
                {uploadingCreate ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="h-4 w-4" />
                )}
                <span>{uploadingCreate ? "جاري الرفع..." : "رفع صورة من الجهاز"}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={uploadingCreate || busy}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    void handleBannerFileUpload(file, "create");
                  }}
                  className="hidden"
                />
              </label>
              {imageUrl ? (
                <button
                  type="button"
                  onClick={() => {
                    setImageUrl("");
                    setImagePath("");
                    setUploadId("");
                  }}
                  className="text-xs text-rose-600 hover:underline"
                >
                  إزالة الصورة
                </button>
              ) : null}
            </div>
            {imageUrl ? (
              <div className="rounded-2xl overflow-hidden border border-etaam-border">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={imageUrl}
                  alt="معاينة صورة البنر"
                  className="w-full h-36 object-cover"
                />
              </div>
            ) : null}
            <input
              type="url"
              value={imageUrl}
              onChange={(e) => {
                setImageUrl(e.target.value);
                setImagePath("");
                setUploadId("");
              }}
              placeholder="https://... (أو استخدم زر الرفع أعلاه)"
              className="etaam-input"
            />
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
            ترتيب الظهور
          </label>
          <input
            type="number"
            min="1"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
            className="etaam-input tabular-nums"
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
            <span>{busy ? "جاري النشر..." : "نشر البنر في التطبيق"}</span>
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
            placeholder="بحث بعنوان البنر، النص، أو الشارة..."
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
              { value: "active", label: "مفعّل" },
              { value: "inactive", label: "مخفي / متوقف" },
            ]}
            ariaLabel="تصفية بحالة البنر"
          />
        </div>
        <div className="sm:col-span-3">
          <SearchableSelect
            value={themeFilter}
            onChange={(val) =>
              setThemeFilter(val as "all" | BannerRecord["colorTheme"])
            }
            options={[
              { value: "all", label: "كل الأنماط" },
              { value: "emerald", label: THEME_LABELS.emerald },
              { value: "cyan", label: THEME_LABELS.cyan },
              { value: "amber", label: THEME_LABELS.amber },
            ]}
            ariaLabel="تصفية بنمط البنر"
          />
        </div>
      </div>

      {filteredBanners.length === 0 ? (
        <div className="etaam-card p-12 text-center text-sm text-etaam-ink-muted flex flex-col items-center gap-2">
          <Megaphone className="h-6 w-6 text-etaam-primary" />
          <span>
            {initialBanners.length === 0
              ? "لا توجد بنرات مضافة بعد. أضف أول بنر ليظهر في تطبيق إطعام."
              : "لا توجد بنرات مطابقة للفلاتر المحددة."}
          </span>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredBanners.map((b) => (
            <div key={b.id} className="etaam-card p-4 space-y-3">
              {b.imageUrl ? (
                <div className="overflow-hidden rounded-2xl border border-etaam-border bg-etaam-soft">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={b.imageUrl}
                    alt={b.title || "بنر إعلاني"}
                    className="h-32 w-full object-cover block"
                  />
                </div>
              ) : (
                <div
                  className={`rounded-2xl p-4 text-white bg-gradient-to-bl ${THEME_GRADIENTS[b.colorTheme]}`}
                >
                  {b.badge ? (
                    <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/20 mb-2">
                      {b.badge}
                    </span>
                  ) : null}
                  <h3 className="font-bold text-base">{b.title}</h3>
                  <p className="text-xs text-white/90 mt-1 leading-relaxed">
                    {b.body}
                  </p>
                </div>
              )}

              <div className="flex items-center justify-between text-xs">
                <span className="text-etaam-ink-muted">
                  {b.imageUrl
                    ? `بنر صورة • ترتيب #${b.sortOrder}`
                    : `النمط: ${THEME_LABELS[b.colorTheme]} • ترتيب #${b.sortOrder}`}
                </span>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleToggle(b.id, !b.isActive)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-semibold transition-all active:scale-95 ${
                      b.isActive
                        ? "bg-etaam-light text-etaam-primary"
                        : "bg-etaam-soft text-etaam-ink-muted"
                    }`}
                  >
                    <Power className="h-3 w-3" />
                    <span>{b.isActive ? "مفعّل (إيقاف)" : "مخفي (تفعيل)"}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => openEditModal(b)}
                    className="inline-flex items-center gap-1 text-etaam-ink bg-etaam-soft hover:bg-etaam-primary/10 hover:text-etaam-primary px-2.5 py-1 rounded-lg font-semibold transition-colors"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>تعديل</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDelete(b)}
                    className="inline-flex items-center gap-1 text-etaam-danger hover:bg-etaam-danger-light px-2 py-1 rounded-lg font-semibold transition-colors"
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

      {editingBanner ? (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => !busy && setEditingBanner(null)}
        >
          <form
            onSubmit={handleSaveEdit}
            onClick={(e) => e.stopPropagation()}
            className="etaam-card w-full max-w-xl p-6 grid grid-cols-1 md:grid-cols-2 gap-4 shadow-2xl"
          >
            <div className="md:col-span-2 flex items-start justify-between gap-3">
              <div>
                <h2 className="font-bold text-lg text-etaam-ink">
                  تعديل البنر الإعلاني
                </h2>
                <p className="text-xs text-etaam-ink-muted mt-0.5">
                  تظهر التعديلات فورياً داخل الشاشة الرئيسية لتطبيق إطعام
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => setEditingBanner(null)}
                className="etaam-btn-secondary shrink-0 px-3 py-1.5 text-xs"
              >
                <X className="h-4 w-4" />
                <span>إغلاق</span>
              </button>
            </div>

            <div className="md:col-span-2 flex gap-2 p-1 rounded-xl bg-etaam-soft w-fit">
              <button
                type="button"
                onClick={() => setEditBannerMode("text")}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  editBannerMode === "text"
                    ? "bg-etaam-primary text-white shadow-sm"
                    : "text-etaam-ink-muted hover:text-etaam-ink"
                }`}
              >
                بنر نصي ملون
              </button>
              <button
                type="button"
                onClick={() => setEditBannerMode("image")}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  editBannerMode === "image"
                    ? "bg-etaam-primary text-white shadow-sm"
                    : "text-etaam-ink-muted hover:text-etaam-ink"
                }`}
              >
                بنر صورة فقط
              </button>
            </div>

            {editBannerMode === "text" ? (
              <>
                <div>
                  <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
                    عنوان البنر *
                  </label>
                  <input
                    required
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="etaam-input"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
                    شارة صغيرة (اختياري)
                  </label>
                  <input
                    value={editBadge}
                    onChange={(e) => setEditBadge(e.target.value)}
                    className="etaam-input"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
                    نص الإعلان *
                  </label>
                  <textarea
                    required
                    rows={2}
                    value={editBody}
                    onChange={(e) => setEditBody(e.target.value)}
                    className="etaam-input"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
                    لون البنر
                  </label>
                  <SearchableSelect
                    value={editColorTheme}
                    onChange={(val) =>
                      setEditColorTheme(val as BannerRecord["colorTheme"])
                    }
                    options={[
                      { value: "emerald", label: THEME_LABELS.emerald },
                      { value: "cyan", label: THEME_LABELS.cyan },
                      { value: "amber", label: THEME_LABELS.amber },
                    ]}
                    ariaLabel="لون البنر"
                  />
                </div>
              </>
            ) : (
              <div className="md:col-span-2 space-y-2">
                <label className="block text-xs font-semibold text-etaam-ink">
                  صورة البنر * (تُعرض الصورة كاملة بدون أي نصوص أو ألوان فوقها)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="etaam-btn-secondary cursor-pointer inline-flex items-center gap-1.5">
                    {uploadingEdit ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Upload className="h-4 w-4" />
                    )}
                    <span>{uploadingEdit ? "جاري الرفع..." : "رفع صورة جديدة"}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={uploadingEdit || busy}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        void handleBannerFileUpload(file, "edit");
                      }}
                      className="hidden"
                    />
                  </label>
                  {editImageUrl ? (
                    <button
                      type="button"
                      onClick={() => {
                        setEditImageUrl("");
                        setEditImagePath("");
                        setEditUploadId("");
                      }}
                      className="text-xs text-rose-600 hover:underline"
                    >
                      إزالة الصورة
                    </button>
                  ) : null}
                </div>
                {editImageUrl ? (
                  <div className="rounded-2xl overflow-hidden border border-etaam-border">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={editImageUrl}
                      alt="معاينة صورة البنر"
                      className="w-full h-36 object-cover"
                    />
                  </div>
                ) : null}
                <input
                  type="url"
                  value={editImageUrl}
                  onChange={(e) => {
                    setEditImageUrl(e.target.value);
                    setEditImagePath("");
                    setEditUploadId("");
                  }}
                  placeholder="https://... (أو استخدم زر الرفع أعلاه)"
                  className="etaam-input"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
                ترتيب الظهور
              </label>
              <input
                type="number"
                min="1"
                value={editSortOrder}
                onChange={(e) => setEditSortOrder(e.target.value)}
                className="etaam-input tabular-nums"
              />
            </div>

            <div className="md:col-span-2 flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setEditingBanner(null)}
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
