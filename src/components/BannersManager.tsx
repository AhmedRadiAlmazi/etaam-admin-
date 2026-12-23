"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Megaphone,
  Plus,
  Trash2,
  CheckCircle2,
  X,
  Search,
  Download,
  Pencil,
  Power,
  Upload,
  Loader2,
  FileText,
  Eye,
  MousePointerClick,
} from "lucide-react";
import type { BannerImageFit, BannerRecord } from "@/types";
import { adminFetch } from "@/lib/utils/admin-fetch";
import { exportRowsToCsv } from "@/lib/utils/csv-export";
import {
  downloadBannersReportPdf,
  downloadSingleBannerPdf,
} from "@/lib/utils/banner-pdf-export";
import {
  getBannerScheduleInfo,
  formatArabicDays,
  type BannerScheduleState,
} from "@/lib/utils/banner-schedule";

const SCHEDULE_BADGE_CLASSES: Record<BannerScheduleState, string> = {
  scheduled: "bg-indigo-100 text-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300",
  active: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300",
  open: "bg-etaam-light text-etaam-primary",
  expiring_soon: "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300",
  expired: "bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-300",
  paused: "bg-etaam-soft text-etaam-ink-muted",
};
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

function calcCtr(impressions: number, clicks: number): string {
  if (!impressions || impressions <= 0) return "0.0%";
  return `${((clicks / impressions) * 100).toFixed(1)}%`;
}

const IMAGE_FIT_OPTIONS: { value: BannerImageFit; label: string }[] = [
  { value: "blur", label: "خلفية ضبابية ذكية (مقترح — بدون قص)" },
  { value: "indigo", label: "خلفية داكنة كحلي إطعام (#1E1B4B)" },
  { value: "cover", label: "ملء كامل (Cover — للتصاميم العريضة)" },
];

function BannerImagePreview({
  src,
  alt,
  fit = "blur",
  heightClass = "h-32",
}: {
  src: string;
  alt: string;
  fit?: BannerImageFit;
  heightClass?: string;
}) {
  if (fit === "cover") {
    return (
      <div className={`relative w-full ${heightClass} overflow-hidden rounded-2xl border border-etaam-border bg-etaam-soft`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} className="w-full h-full object-cover block" />
      </div>
    );
  }
  return (
    <div
      className={`relative w-full ${heightClass} overflow-hidden rounded-2xl border border-etaam-border ${fit === "indigo" ? "bg-[#1E1B4B]" : "bg-[#111322]"
        }`}
    >
      {fit === "blur" ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover scale-110 blur-xl opacity-75 pointer-events-none"
          />
          <div className="absolute inset-0 bg-black/20 pointer-events-none" />
        </>
      ) : null}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        className="relative z-10 w-full h-full object-contain block"
      />
    </div>
  );
}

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
  const [imageFit, setImageFit] = useState<BannerImageFit>("blur");
  const [imagePath, setImagePath] = useState("");
  const [uploadId, setUploadId] = useState("");
  const [uploadingCreate, setUploadingCreate] = useState(false);
  const [sortOrder, setSortOrder] = useState("1");
  const [isAd, setIsAd] = useState(false);
  const [advertiserName, setAdvertiserName] = useState("");
  const [details, setDetails] = useState("");
  const [locationText, setLocationText] = useState("");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [phone, setPhone] = useState("");
  const [actionUrl, setActionUrl] = useState("");
  const [actionLabel, setActionLabel] = useState("");
  const [startAt, setStartAt] = useState("");
  const [endAt, setEndAt] = useState("");

  const [busy, setBusy] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingPdfId, setExportingPdfId] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [viewingBanner, setViewingBanner] = useState<BannerRecord | null>(null);
  const [editingBanner, setEditingBanner] = useState<BannerRecord | null>(null);
  const [editBannerMode, setEditBannerMode] = useState<"text" | "image">("text");
  const [editTitle, setEditTitle] = useState("");
  const [editBody, setEditBody] = useState("");
  const [editBadge, setEditBadge] = useState("");
  const [editColorTheme, setEditColorTheme] =
    useState<BannerRecord["colorTheme"]>("emerald");
  const [editImageUrl, setEditImageUrl] = useState("");
  const [editImageFit, setEditImageFit] = useState<BannerImageFit>("blur");
  const [editImagePath, setEditImagePath] = useState("");
  const [editUploadId, setEditUploadId] = useState("");
  const [uploadingEdit, setUploadingEdit] = useState(false);
  const [editSortOrder, setEditSortOrder] = useState("1");
  const [editIsAd, setEditIsAd] = useState(false);
  const [editAdvertiserName, setEditAdvertiserName] = useState("");
  const [editDetails, setEditDetails] = useState("");
  const [editLocationText, setEditLocationText] = useState("");
  const [editLatitude, setEditLatitude] = useState("");
  const [editLongitude, setEditLongitude] = useState("");
  const [editWhatsapp, setEditWhatsapp] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editActionUrl, setEditActionUrl] = useState("");
  const [editActionLabel, setEditActionLabel] = useState("");
  const [editStartAt, setEditStartAt] = useState("");
  const [editEndAt, setEditEndAt] = useState("");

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
        b.badge.toLowerCase().includes(q) ||
        (b.advertiserName ?? "").toLowerCase().includes(q) ||
        (b.details ?? "").toLowerCase().includes(q) ||
        (b.locationText ?? "").toLowerCase().includes(q)
      );
    });
  }, [initialBanners, searchQuery, statusFilter, themeFilter]);

  function handleExportCsv() {
    exportRowsToCsv(
      "etaam-banners",
      [
        { header: "المعرف", value: (b) => b.id },
        { header: "النوع", value: (b) => (b.imageUrl ? "بنر صورة" : "بنر نصي") },
        { header: "العنوان", value: (b) => b.title },
        { header: "النص", value: (b) => b.body },
        { header: "الشارة", value: (b) => b.badge },
        { header: "النمط", value: (b) => THEME_LABELS[b.colorTheme] },
        { header: "الترتيب", value: (b) => b.sortOrder },
        { header: "إعلان تجاري", value: (b) => (b.isAd ? "نعم" : "لا") },
        { header: "اسم المعلن", value: (b) => b.advertiserName ?? "" },
        { header: "تفاصيل الإعلان / العرض", value: (b) => b.details ?? "" },
        { header: "بداية الحملة", value: (b) => b.startAt ?? "" },
        { header: "نهاية الحملة", value: (b) => b.endAt ?? "" },
        { header: "حالة العقد", value: (b) => getBannerScheduleInfo(b).badgeText },
        { header: "الأيام المتبقية", value: (b) => getBannerScheduleInfo(b).daysRemaining ?? "" },
        { header: "الأيام الزائدة بعد الانتهاء", value: (b) => getBannerScheduleInfo(b).daysOverdue ?? 0 },
        { header: "المشاهدات", value: (b) => b.impressionsCount ?? 0 },
        { header: "النقرات", value: (b) => b.clicksCount ?? 0 },
        { header: "مشاهدات بعد انتهاء العقد", value: (b) => b.postContractImpressions ?? 0 },
        { header: "نقرات بعد انتهاء العقد", value: (b) => b.postContractClicks ?? 0 },
        {
          header: "نسبة التفاعل CTR",
          value: (b) => calcCtr(b.impressionsCount ?? 0, b.clicksCount ?? 0),
        },
        { header: "نقرات واتساب", value: (b) => b.whatsappClicks ?? 0 },
        { header: "نقرات اتصال", value: (b) => b.phoneClicks ?? 0 },
        { header: "نقرات الخريطة", value: (b) => b.mapClicks ?? 0 },
        { header: "نقرات الرابط", value: (b) => b.linkClicks ?? 0 },
        { header: "وصف الموقع", value: (b) => b.locationText ?? "" },
        { header: "خط العرض", value: (b) => b.latitude ?? "" },
        { header: "خط الطول", value: (b) => b.longitude ?? "" },
        { header: "واتساب", value: (b) => b.whatsapp ?? "" },
        { header: "الهاتف", value: (b) => b.phone ?? "" },
        { header: "الرابط الخارجي", value: (b) => b.actionUrl ?? "" },
        { header: "نص زر الرابط", value: (b) => b.actionLabel ?? "" },
        { header: "رابط الصورة", value: (b) => b.imageUrl ?? "" },
        { header: "الحالة", value: (b) => (b.isActive ? "مفعّل" : "مخفي") },
      ],
      filteredBanners
    );
  }

  async function handleExportPdf() {
    const parts: string[] = [];
    if (statusFilter === "active") parts.push("الحالة: مفعّل فقط");
    else if (statusFilter === "inactive") parts.push("الحالة: مخفي / متوقف");
    else parts.push("كل الحالات");
    if (themeFilter !== "all") parts.push(`النمط: ${THEME_LABELS[themeFilter]}`);
    if (searchQuery.trim()) parts.push(`بحث: «${searchQuery.trim()}»`);

    setExportingPdf(true);
    try {
      await downloadBannersReportPdf(filteredBanners, parts.join(" • "));
      toast.success("تم تنزيل التقرير", "تم تحميل ملف PDF بنجاح على جهازك.");
    } catch (err) {
      toast.error(
        "تعذر تنزيل PDF",
        err instanceof Error ? err.message : "حدث خطأ أثناء إنشاء ملف PDF."
      );
    } finally {
      setExportingPdf(false);
    }
  }

  async function handleExportSinglePdf(b: BannerRecord) {
    setExportingPdfId(b.id);
    try {
      await downloadSingleBannerPdf(b);
      toast.success("تم تنزيل الوثيقة", "تم تحميل بطاقة الإعلان PDF بنجاح على جهازك.");
    } catch (err) {
      toast.error(
        "تعذر تنزيل PDF",
        err instanceof Error ? err.message : "حدث خطأ أثناء إنشاء ملف PDF."
      );
    } finally {
      setExportingPdfId(null);
    }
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
      const adPayload = {
        isAd,
        advertiserName,
        details,
        locationText,
        latitude: latitude.trim() === "" ? null : Number(latitude),
        longitude: longitude.trim() === "" ? null : Number(longitude),
        whatsapp,
        phone,
        actionUrl,
        actionLabel,
        startAt: startAt.trim() || null,
        endAt: endAt.trim() || null,
      };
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
              imageFit,
              imagePath,
              uploadId,
              sortOrder: Number(sortOrder),
              ...adPayload,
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
              ...adPayload,
            }
        ),
      });
      setTitle("");
      setBody("");
      setBadge("");
      setImageUrl("");
      setImageFit("blur");
      setImagePath("");
      setUploadId("");
      setIsAd(false);
      setAdvertiserName("");
      setDetails("");
      setLocationText("");
      setLatitude("");
      setLongitude("");
      setWhatsapp("");
      setPhone("");
      setActionUrl("");
      setActionLabel("");
      setStartAt("");
      setEndAt("");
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
    setEditImageFit(b.imageFit ?? "blur");
    setEditImagePath("");
    setEditUploadId("");
    setEditSortOrder(String(b.sortOrder));
    setEditIsAd(Boolean(b.isAd));
    setEditAdvertiserName(b.advertiserName ?? "");
    setEditDetails(b.details ?? "");
    setEditLocationText(b.locationText ?? "");
    setEditLatitude(
      b.latitude !== null && b.latitude !== undefined ? String(b.latitude) : ""
    );
    setEditLongitude(
      b.longitude !== null && b.longitude !== undefined ? String(b.longitude) : ""
    );
    setEditWhatsapp(b.whatsapp ?? "");
    setEditPhone(b.phone ?? "");
    setEditActionUrl(b.actionUrl ?? "");
    setEditActionLabel(b.actionLabel ?? "");
    setEditStartAt(b.startAt ?? "");
    setEditEndAt(b.endAt ?? "");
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
      const editAdPayload = {
        isAd: editIsAd,
        advertiserName: editAdvertiserName,
        details: editDetails,
        locationText: editLocationText,
        latitude: editLatitude.trim() === "" ? null : Number(editLatitude),
        longitude: editLongitude.trim() === "" ? null : Number(editLongitude),
        whatsapp: editWhatsapp,
        phone: editPhone,
        actionUrl: editActionUrl,
        actionLabel: editActionLabel,
        startAt: editStartAt.trim() || null,
        endAt: editEndAt.trim() || null,
      };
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
              imageFit: editImageFit,
              ...(editImagePath ? { imagePath: editImagePath } : {}),
              ...(editUploadId ? { uploadId: editUploadId } : {}),
              sortOrder: Number(editSortOrder),
              ...editAdPayload,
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
              ...editAdPayload,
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
      title: `حذف البنر «${b.title || b.advertiserName || "بنر صورة"}»؟`,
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
              تظهر البنرات المفعّلة تلقائياً في الشاشة الرئيسية لتطبيق إطعام مع تتبّع المشاهدات والنقرات
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={filteredBanners.length === 0 || exportingPdf}
              className="etaam-btn-secondary border-etaam-primary/40 text-etaam-indigo hover:bg-etaam-light"
              title="تنزيل تقرير PDF مباشرة على جهازك بهوية إطعام الرسمية"
            >
              {exportingPdf ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileText className="h-4 w-4" />
              )}
              <span>
                {exportingPdf
                  ? "جاري تجهيز PDF..."
                  : `تصدير PDF (${filteredBanners.length})`}
              </span>
            </button>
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
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${bannerMode === "text"
                  ? "bg-etaam-primary text-white shadow-sm"
                  : "text-etaam-ink-muted hover:text-etaam-ink"
                }`}
            >
              بنر نصي ملون
            </button>
            <button
              type="button"
              onClick={() => setBannerMode("image")}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${bannerMode === "image"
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
                  <span>
                    {uploadingCreate ? "جاري الرفع..." : "رفع صورة من الجهاز"}
                  </span>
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
                <BannerImagePreview
                  src={imageUrl}
                  alt="معاينة صورة البنر"
                  fit={imageFit}
                  heightClass="h-36"
                />
              ) : null}
              <div>
                <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
                  طريقة ملاءمة الصورة داخل البنر
                </label>
                <SearchableSelect
                  value={imageFit}
                  onChange={(val) => setImageFit(val as BannerImageFit)}
                  options={IMAGE_FIT_OPTIONS}
                  ariaLabel="طريقة ملاءمة الصورة"
                />
              </div>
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

          <div className="md:col-span-2 rounded-2xl border border-etaam-border bg-etaam-soft/40 p-4 grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-etaam-ink">
                  تفاصيل المعلن وفترة الحملة (اختياري)
                </h3>
                <p className="text-[11px] text-etaam-ink-muted">
                  إذا أضفت أياً من هذه البيانات، تصبح البطاقة قابلة للضغط داخل التطبيق وتفتح نافذة تفاصيل المعلن والموقع وأزرار التواصل.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-etaam-ink cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isAd}
                  onChange={(e) => setIsAd(e.target.checked)}
                  className="h-4 w-4 rounded border-etaam-border accent-etaam-primary"
                />
                <span>إظهار شارة «إعلان»</span>
              </label>
            </div>

            <div>
              <label className="block text-xs font-semibold text-etaam-ink mb-1">
                اسم المعلن (مطعم / جهة)
              </label>
              <input
                value={advertiserName}
                onChange={(e) => setAdvertiserName(e.target.value)}
                placeholder="مثال: مطعم الشيباني"
                className="etaam-input"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-etaam-ink mb-1">
                الموقع (وصف العنوان)
              </label>
              <input
                value={locationText}
                onChange={(e) => setLocationText(e.target.value)}
                placeholder="مثال: صنعاء - حي حدة - أمام ..."
                className="etaam-input"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-etaam-ink mb-1">
                بداية الحملة (اختياري)
              </label>
              <input
                type="date"
                value={startAt}
                onChange={(e) => setStartAt(e.target.value)}
                className="etaam-input tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-etaam-ink mb-1">
                نهاية الحملة (اختياري)
              </label>
              <input
                type="date"
                value={endAt}
                onChange={(e) => setEndAt(e.target.value)}
                className="etaam-input tabular-nums"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-etaam-ink mb-1">
                تفاصيل الإعلان / العرض
              </label>
              <textarea
                rows={3}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="اكتب تفاصيل العرض، الخصم، أوقات العمل أو أي ملاحظات تهم العميل..."
                className="etaam-input"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-etaam-ink mb-1">
                رقم الواتساب
              </label>
              <input
                type="tel"
                dir="ltr"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="+967770000000"
                className="etaam-input"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-etaam-ink mb-1">
                رقم الاتصال المباشر
              </label>
              <input
                type="tel"
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="770000000"
                className="etaam-input"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-etaam-ink mb-1">
                خط العرض (Latitude) للخريطة
              </label>
              <input
                type="number"
                step="any"
                dir="ltr"
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
                placeholder="15.3520"
                className="etaam-input tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-etaam-ink mb-1">
                خط الطول (Longitude) للخريطة
              </label>
              <input
                type="number"
                step="any"
                dir="ltr"
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
                placeholder="44.2075"
                className="etaam-input tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-etaam-ink mb-1">
                رابط خارجي (منيو / إنستقرام / عرض)
              </label>
              <input
                type="url"
                dir="ltr"
                value={actionUrl}
                onChange={(e) => setActionUrl(e.target.value)}
                placeholder="https://..."
                className="etaam-input"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-etaam-ink mb-1">
                نص زر الرابط
              </label>
              <input
                value={actionLabel}
                onChange={(e) => setActionLabel(e.target.value)}
                placeholder="مثال: عرض المنيو"
                className="etaam-input"
              />
            </div>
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
            placeholder="بحث بعنوان البنر، النص، الشارة، أو اسم المعلن..."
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
          {filteredBanners.map((b) => {
            const impressions = b.impressionsCount ?? 0;
            const clicks = b.clicksCount ?? 0;
            const postImp = b.postContractImpressions ?? 0;
            const postClk = b.postContractClicks ?? 0;
            const ctr = calcCtr(impressions, clicks);
            const schedule = getBannerScheduleInfo(b);
            return (
              <div key={b.id} className="etaam-card p-4 space-y-3">
                <button
                  type="button"
                  onClick={() => setViewingBanner(b)}
                  className="block w-full text-right cursor-pointer transition-opacity hover:opacity-95 focus:outline-none focus:ring-2 focus:ring-etaam-primary/40 rounded-2xl"
                  title="اضغط لعرض كل بيانات البنر والإحصائيات"
                >
                  {b.imageUrl ? (
                    <BannerImagePreview
                      src={b.imageUrl}
                      alt={b.title || "بنر إعلاني"}
                      fit={b.imageFit ?? "blur"}
                      heightClass="h-32"
                    />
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
                </button>

                <div className="flex flex-wrap items-center gap-3 px-3 py-2 rounded-xl bg-etaam-soft/60 border border-etaam-border text-[11px] tabular-nums">
                  <span className="inline-flex items-center gap-1 font-bold text-etaam-ink">
                    <Eye className="h-3.5 w-3.5 text-etaam-ink-muted" />
                    <span>{impressions.toLocaleString("en-US")} مشاهدة</span>
                  </span>
                  <span className="inline-flex items-center gap-1 font-bold text-etaam-ink">
                    <MousePointerClick className="h-3.5 w-3.5 text-etaam-primary" />
                    <span>{clicks.toLocaleString("en-US")} نقرة</span>
                  </span>
                  <span className="font-extrabold text-etaam-primary">
                    CTR: {ctr}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold mr-auto ${SCHEDULE_BADGE_CLASSES[schedule.state]}`}
                  >
                    {schedule.badgeText}
                  </span>
                  {(b.startAt || b.endAt) ? (
                    <span className="w-full text-[10.5px] text-etaam-ink-muted flex flex-wrap items-center gap-2 pt-1 border-t border-etaam-border/60">
                      <span>الفترة: {b.startAt ?? "—"} ← {b.endAt ?? "مفتوح"}</span>
                      {(postImp > 0 || postClk > 0) ? (
                        <span className="text-rose-700 dark:text-rose-300 font-semibold">
                          بعد انتهاء العقد: {postImp} مشاهدة · {postClk} نقرة
                        </span>
                      ) : null}
                    </span>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-etaam-ink-muted">
                      {b.imageUrl
                        ? `بنر صورة • ترتيب #${b.sortOrder}`
                        : `النمط: ${THEME_LABELS[b.colorTheme]} • ترتيب #${b.sortOrder}`}
                    </span>
                    {b.isAd ? (
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold">
                        إعلان
                      </span>
                    ) : null}
                    {(b.advertiserName ||
                      b.details ||
                      b.locationText ||
                      b.whatsapp ||
                      b.phone ||
                      b.actionUrl ||
                      (b.latitude !== null && b.latitude !== undefined)) ? (
                      <span className="px-2 py-0.5 rounded-full bg-etaam-light text-etaam-dark text-[11px] font-semibold">
                        {b.advertiserName
                          ? `المعلن: ${b.advertiserName}`
                          : "قابل للضغط"}
                      </span>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleToggle(b.id, !b.isActive)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-semibold transition-all active:scale-95 ${b.isActive
                          ? "bg-etaam-light text-etaam-primary"
                          : "bg-etaam-soft text-etaam-ink-muted"
                        }`}
                    >
                      <Power className="h-3 w-3" />
                      <span>{b.isActive ? "مفعّل (إيقاف)" : "مخفي (تفعيل)"}</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy || exportingPdfId === b.id}
                      onClick={() => handleExportSinglePdf(b)}
                      className="inline-flex items-center gap-1 text-etaam-indigo bg-etaam-light hover:bg-etaam-primary/15 px-2.5 py-1 rounded-lg font-semibold transition-colors disabled:opacity-60"
                      title="تنزيل وثيقة PDF رسمية لهذا الإعلان مباشرة"
                    >
                      {exportingPdfId === b.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <FileText className="h-3.5 w-3.5" />
                      )}
                      <span>{exportingPdfId === b.id ? "..." : "PDF"}</span>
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
            );
          })}
        </div>
      )}

      {editingBanner ? (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => !busy && setEditingBanner(null)}
        >
          <form
            onSubmit={handleSaveEdit}
            onClick={(e) => e.stopPropagation()}
            className="etaam-card w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-2 gap-4 shadow-2xl"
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
                className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${editBannerMode === "text"
                    ? "bg-etaam-primary text-white shadow-sm"
                    : "text-etaam-ink-muted hover:text-etaam-ink"
                  }`}
              >
                بنر نصي ملون
              </button>
              <button
                type="button"
                onClick={() => setEditBannerMode("image")}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${editBannerMode === "image"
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
                    <span>
                      {uploadingEdit ? "جاري الرفع..." : "رفع صورة جديدة"}
                    </span>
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
                  <BannerImagePreview
                    src={editImageUrl}
                    alt="معاينة صورة البنر"
                    fit={editImageFit}
                    heightClass="h-36"
                  />
                ) : null}
                <div>
                  <label className="block text-xs font-semibold text-etaam-ink mb-1.5">
                    طريقة ملاءمة الصورة داخل البنر
                  </label>
                  <SearchableSelect
                    value={editImageFit}
                    onChange={(val) => setEditImageFit(val as BannerImageFit)}
                    options={IMAGE_FIT_OPTIONS}
                    ariaLabel="طريقة ملاءمة الصورة"
                  />
                </div>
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

            <div className="md:col-span-2 rounded-2xl border border-etaam-border bg-etaam-soft/40 p-4 grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-etaam-ink">
                    تفاصيل المعلن وفترة الحملة (اختياري)
                  </h3>
                  <p className="text-[11px] text-etaam-ink-muted">
                    تظهر هذه البيانات عند ضغط المستخدم على البنر داخل التطبيق.
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-etaam-ink cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={editIsAd}
                    onChange={(e) => setEditIsAd(e.target.checked)}
                    className="h-4 w-4 rounded border-etaam-border accent-etaam-primary"
                  />
                  <span>إظهار شارة «إعلان»</span>
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold text-etaam-ink mb-1">
                  اسم المعلن (مطعم / جهة)
                </label>
                <input
                  value={editAdvertiserName}
                  onChange={(e) => setEditAdvertiserName(e.target.value)}
                  placeholder="مثال: مطعم الشيباني"
                  className="etaam-input"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-etaam-ink mb-1">
                  الموقع (وصف العنوان)
                </label>
                <input
                  value={editLocationText}
                  onChange={(e) => setEditLocationText(e.target.value)}
                  placeholder="مثال: صنعاء - حي حدة - أمام ..."
                  className="etaam-input"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-etaam-ink mb-1">
                  بداية الحملة (اختياري)
                </label>
                <input
                  type="date"
                  value={editStartAt}
                  onChange={(e) => setEditStartAt(e.target.value)}
                  className="etaam-input tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-etaam-ink mb-1">
                  نهاية الحملة (اختياري)
                </label>
                <input
                  type="date"
                  value={editEndAt}
                  onChange={(e) => setEditEndAt(e.target.value)}
                  className="etaam-input tabular-nums"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-etaam-ink mb-1">
                  تفاصيل الإعلان / العرض
                </label>
                <textarea
                  rows={3}
                  value={editDetails}
                  onChange={(e) => setEditDetails(e.target.value)}
                  placeholder="اكتب تفاصيل العرض، الخصم، أوقات العمل..."
                  className="etaam-input"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-etaam-ink mb-1">
                  رقم الواتساب
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  value={editWhatsapp}
                  onChange={(e) => setEditWhatsapp(e.target.value)}
                  placeholder="+967770000000"
                  className="etaam-input"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-etaam-ink mb-1">
                  رقم الاتصال المباشر
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  placeholder="770000000"
                  className="etaam-input"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-etaam-ink mb-1">
                  خط العرض (Latitude) للخريطة
                </label>
                <input
                  type="number"
                  step="any"
                  dir="ltr"
                  value={editLatitude}
                  onChange={(e) => setEditLatitude(e.target.value)}
                  placeholder="15.3520"
                  className="etaam-input tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-etaam-ink mb-1">
                  خط الطول (Longitude) للخريطة
                </label>
                <input
                  type="number"
                  step="any"
                  dir="ltr"
                  value={editLongitude}
                  onChange={(e) => setEditLongitude(e.target.value)}
                  placeholder="44.2075"
                  className="etaam-input tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-etaam-ink mb-1">
                  رابط خارجي (منيو / إنستقرام / عرض)
                </label>
                <input
                  type="url"
                  dir="ltr"
                  value={editActionUrl}
                  onChange={(e) => setEditActionUrl(e.target.value)}
                  placeholder="https://..."
                  className="etaam-input"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-etaam-ink mb-1">
                  نص زر الرابط
                </label>
                <input
                  value={editActionLabel}
                  onChange={(e) => setEditActionLabel(e.target.value)}
                  placeholder="مثال: عرض المنيو"
                  className="etaam-input"
                />
              </div>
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

      {viewingBanner ? (() => {
        const vb = viewingBanner;
        const imp = vb.impressionsCount ?? 0;
        const clk = vb.clicksCount ?? 0;
        const ctr = calcCtr(imp, clk);
        const wa = vb.whatsappClicks ?? 0;
        const ph = vb.phoneClicks ?? 0;
        const mp = vb.mapClicks ?? 0;
        const ln = vb.linkClicks ?? 0;
        const postImp = vb.postContractImpressions ?? 0;
        const postClk = vb.postContractClicks ?? 0;
        const vbSchedule = getBannerScheduleInfo(vb);
        const hasCoords =
          vb.latitude !== null &&
          vb.latitude !== undefined &&
          vb.longitude !== null &&
          vb.longitude !== undefined;
        const mapsUrl = hasCoords
          ? `https://www.google.com/maps/search/?api=1&query=${vb.latitude},${vb.longitude}`
          : vb.locationText?.trim()
            ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(vb.locationText.trim())}`
            : "";
        return (
          <div
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
            onClick={() => setViewingBanner(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="etaam-card w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-bold text-lg text-etaam-ink">
                    {vb.title || vb.advertiserName || "بيانات البنر"}
                  </h2>
                  <p className="text-xs text-etaam-ink-muted mt-0.5 tabular-nums">
                    المعرف: <span dir="ltr">{vb.id}</span> • الترتيب #{vb.sortOrder}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setViewingBanner(null)}
                  className="etaam-btn-secondary shrink-0 px-3 py-1.5 text-xs"
                >
                  <X className="h-4 w-4" />
                  <span>إغلاق</span>
                </button>
              </div>

              {vb.imageUrl ? (
                <BannerImagePreview
                  src={vb.imageUrl}
                  alt={vb.title || "بنر إعلاني"}
                  fit={vb.imageFit === "cover" ? "blur" : (vb.imageFit ?? "blur")}
                  heightClass="h-52"
                />
              ) : (
                <div
                  className={`rounded-2xl p-5 text-white bg-gradient-to-bl ${THEME_GRADIENTS[vb.colorTheme]}`}
                >
                  {vb.badge ? (
                    <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/20 mb-2">
                      {vb.badge}
                    </span>
                  ) : null}
                  <h3 className="font-bold text-lg">{vb.title}</h3>
                  <p className="text-sm text-white/90 mt-1 leading-relaxed">{vb.body}</p>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span
                  className={`px-2.5 py-1 rounded-full font-bold ${
                    vb.isActive
                      ? "bg-etaam-light text-etaam-primary"
                      : "bg-etaam-soft text-etaam-ink-muted"
                  }`}
                >
                  {vb.isActive ? "مفعّل في التطبيق" : "مخفي / متوقف"}
                </span>
                {vb.isAd ? (
                  <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 font-bold">
                    إعلان تجاري
                  </span>
                ) : null}
                <span className="px-2.5 py-1 rounded-full bg-etaam-soft text-etaam-ink font-semibold">
                  {vb.imageUrl
                    ? `بنر صورة (${IMAGE_FIT_OPTIONS.find((o) => o.value === (vb.imageFit ?? "blur"))?.label ?? vb.imageFit})`
                    : `بنر نصي (${THEME_LABELS[vb.colorTheme]})`}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-etaam-soft text-etaam-ink-muted font-semibold tabular-nums">
                  الفترة: {vb.startAt || vb.endAt ? `${vb.startAt ?? "—"} ← ${vb.endAt ?? "مفتوح"}` : "مفتوحة"}
                </span>
                <span className={`px-2.5 py-1 rounded-full font-bold ${SCHEDULE_BADGE_CLASSES[vbSchedule.state]}`}>
                  {vbSchedule.badgeText}
                </span>
                {vbSchedule.contractDays !== null ? (
                  <span className="px-2.5 py-1 rounded-full bg-etaam-soft text-etaam-ink font-semibold">
                    مدة العقد: {formatArabicDays(vbSchedule.contractDays)}
                  </span>
                ) : null}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center tabular-nums">
                <div className="rounded-xl border border-etaam-border bg-etaam-soft/50 p-3">
                  <div className="text-lg font-extrabold text-etaam-ink">{imp.toLocaleString("en-US")}</div>
                  <div className="text-[11px] text-etaam-ink-muted">المشاهدات</div>
                </div>
                <div className="rounded-xl border border-etaam-border bg-etaam-soft/50 p-3">
                  <div className="text-lg font-extrabold text-etaam-primary">{clk.toLocaleString("en-US")}</div>
                  <div className="text-[11px] text-etaam-ink-muted">النقرات</div>
                </div>
                <div className="rounded-xl border border-etaam-border bg-etaam-soft/50 p-3">
                  <div className="text-lg font-extrabold text-etaam-primary">{ctr}</div>
                  <div className="text-[11px] text-etaam-ink-muted">نسبة التفاعل CTR</div>
                </div>
                <div className="rounded-xl border border-etaam-border bg-etaam-soft/50 p-3">
                  <div className="text-lg font-extrabold text-etaam-ink">{(wa + ph + mp + ln).toLocaleString("en-US")}</div>
                  <div className="text-[11px] text-etaam-ink-muted">نقرات الأزرار</div>
                </div>
              </div>

              <div className="rounded-xl border border-etaam-border bg-etaam-soft/30 px-4 py-2.5 text-xs text-etaam-ink flex flex-wrap gap-x-5 gap-y-1 tabular-nums">
                <span>واتساب: <strong>{wa}</strong></span>
                <span>اتصال: <strong>{ph}</strong></span>
                <span>خريطة: <strong>{mp}</strong></span>
                <span>رابط خارجي: <strong>{ln}</strong></span>
                <span className="text-rose-700 dark:text-rose-300">
                  بعد انتهاء العقد: <strong>{postImp} مشاهدة · {postClk} نقرة</strong>
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div className="rounded-xl border border-etaam-border p-3">
                  <div className="text-[11px] font-semibold text-etaam-ink-muted">اسم المعلن</div>
                  <div className="font-bold text-etaam-ink mt-0.5">{vb.advertiserName || "—"}</div>
                </div>
                <div className="rounded-xl border border-etaam-border p-3">
                  <div className="text-[11px] font-semibold text-etaam-ink-muted">الشارة</div>
                  <div className="font-bold text-etaam-ink mt-0.5">{vb.badge || "—"}</div>
                </div>
                <div className="rounded-xl border border-etaam-border p-3">
                  <div className="text-[11px] font-semibold text-etaam-ink-muted">رقم الواتساب</div>
                  <div className="font-bold text-etaam-ink mt-0.5" dir="ltr">{vb.whatsapp || "—"}</div>
                </div>
                <div className="rounded-xl border border-etaam-border p-3">
                  <div className="text-[11px] font-semibold text-etaam-ink-muted">رقم الاتصال</div>
                  <div className="font-bold text-etaam-ink mt-0.5" dir="ltr">{vb.phone || "—"}</div>
                </div>
                <div className="sm:col-span-2 rounded-xl border border-etaam-border p-3">
                  <div className="text-[11px] font-semibold text-etaam-ink-muted">الموقع</div>
                  <div className="font-bold text-etaam-ink mt-0.5 flex flex-wrap items-center gap-2">
                    <span>{vb.locationText || "—"}</span>
                    {hasCoords ? (
                      <span className="text-xs font-normal text-etaam-ink-muted tabular-nums" dir="ltr">
                        ({vb.latitude}, {vb.longitude})
                      </span>
                    ) : null}
                    {mapsUrl ? (
                      <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-semibold text-etaam-primary hover:underline"
                      >
                        فتح في الخريطة
                      </a>
                    ) : null}
                  </div>
                </div>
                {vb.actionUrl ? (
                  <div className="sm:col-span-2 rounded-xl border border-etaam-border p-3">
                    <div className="text-[11px] font-semibold text-etaam-ink-muted">
                      الرابط الخارجي ({vb.actionLabel || "رابط"})
                    </div>
                    <a
                      href={vb.actionUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      dir="ltr"
                      className="font-semibold text-etaam-primary hover:underline break-all mt-0.5 block"
                    >
                      {vb.actionUrl}
                    </a>
                  </div>
                ) : null}
                {vb.body ? (
                  <div className="sm:col-span-2 rounded-xl border border-etaam-border p-3">
                    <div className="text-[11px] font-semibold text-etaam-ink-muted">النص المختصر</div>
                    <div className="text-etaam-ink mt-0.5 whitespace-pre-wrap">{vb.body}</div>
                  </div>
                ) : null}
                {vb.details ? (
                  <div className="sm:col-span-2 rounded-xl border border-etaam-border bg-etaam-soft/40 p-3">
                    <div className="text-[11px] font-semibold text-etaam-ink-muted">تفاصيل الإعلان / العرض</div>
                    <div className="text-etaam-ink mt-1 whitespace-pre-wrap leading-relaxed">{vb.details}</div>
                  </div>
                ) : null}
              </div>

              <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-etaam-border">
                <button
                  type="button"
                  disabled={exportingPdfId === vb.id}
                  onClick={() => handleExportSinglePdf(vb)}
                  className="etaam-btn-secondary"
                >
                  {exportingPdfId === vb.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <FileText className="h-4 w-4" />
                  )}
                  <span>تصدير PDF للمعلن</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setViewingBanner(null);
                    openEditModal(vb);
                  }}
                  className="etaam-btn-primary"
                >
                  <Pencil className="h-4 w-4" />
                  <span>تعديل البنر</span>
                </button>
              </div>
            </div>
          </div>
        );
      })() : null}
    </div>
  );
}
