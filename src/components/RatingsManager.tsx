"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Star, Award, UtensilsCrossed, UserCheck, UserX, Download, Search, Trash2 } from "lucide-react";
import { adminFetch } from "@/lib/utils/admin-fetch";
import { exportRowsToCsv } from "@/lib/utils/csv-export";
import { SearchableSelect } from "./SearchableSelect";
import { useAdminFeedback } from "./AdminFeedbackProvider";
import type {
  BinRecord,
  DonorSummaryRecord,
  FoodCategoryRecord,
  FoodItemRecord,
  FoodRatingRecord,
} from "@/types";

type SortMode = "highest_rating" | "most_rated" | "lowest_rating";

export function RatingsManager({
  items,
  donors,
  ratings,
  categories,
  bins,
}: {
  items: FoodItemRecord[];
  donors: DonorSummaryRecord[];
  ratings: FoodRatingRecord[];
  categories: FoodCategoryRecord[];
  bins: BinRecord[];
}) {
  const router = useRouter();
  const { confirm, toast } = useAdminFeedback();
  const [tab, setTab] = useState<"foods" | "donors" | "reviews">("foods");
  const [sortMode, setSortMode] = useState<SortMode>("highest_rating");
  const [foodSearch, setFoodSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [binFilter, setBinFilter] = useState<string>("all");
  const [donorFilter, setDonorFilter] = useState<string>("all");

  // Tab 2 (donors) filters
  const [donorSearch, setDonorSearch] = useState("");
  const [donorAccountFilter, setDonorAccountFilter] = useState<
    "all" | "with_account" | "without_account"
  >("all");

  // Tab 3 (reviews) filters & busy state
  const [reviewSearch, setReviewSearch] = useState("");
  const [reviewStarsFilter, setReviewStarsFilter] = useState<string>("all");
  const [reviewCategoryFilter, setReviewCategoryFilter] = useState<string>("all");
  const [busy, setBusy] = useState(false);

  const donorNameByKey = useMemo(() => {
    const map = new Map<string, DonorSummaryRecord>();
    for (const d of donors) {
      map.set(d.donorKey, d);
    }
    return map;
  }, [donors]);

  const foodTitleById = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of items) {
      map.set(item.id, item.title);
    }
    return map;
  }, [items]);

  const sortedFoods = useMemo(() => {
    const q = foodSearch.trim().toLowerCase();
    const filtered = items.filter((item) => {
      if (categoryFilter !== "all" && item.categoryId !== categoryFilter) {
        return false;
      }
      if (binFilter !== "all" && item.binId !== binFilter) return false;
      if (donorFilter !== "all") {
        const key = item.donorUid || item.donorDeviceId || "unknown";
        if (key !== donorFilter) return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.categoryNameAr.toLowerCase().includes(q) ||
        item.binName.toLowerCase().includes(q) ||
        item.donorDisplayName.toLowerCase().includes(q)
      );
    });

    return [...filtered].sort((a, b) => {
      if (sortMode === "highest_rating") {
        if (b.averageRating !== a.averageRating) {
          return b.averageRating - a.averageRating;
        }
        return b.ratingCount - a.ratingCount;
      }
      if (sortMode === "most_rated") {
        if (b.ratingCount !== a.ratingCount) {
          return b.ratingCount - a.ratingCount;
        }
        return b.averageRating - a.averageRating;
      }
      // lowest_rating: show rated items with lowest score first, unrated last
      if (a.ratingCount === 0 && b.ratingCount > 0) return 1;
      if (b.ratingCount === 0 && a.ratingCount > 0) return -1;
      if (a.averageRating !== b.averageRating) {
        return a.averageRating - b.averageRating;
      }
      return b.ratingCount - a.ratingCount;
    });
  }, [items, foodSearch, categoryFilter, binFilter, donorFilter, sortMode]);

  const filteredDonors = useMemo(() => {
    const q = donorSearch.trim().toLowerCase();
    return donors.filter((d) => {
      if (donorAccountFilter === "with_account" && !d.hasAccount) return false;
      if (donorAccountFilter === "without_account" && d.hasAccount) return false;
      if (!q) return true;
      return (
        d.displayName.toLowerCase().includes(q) ||
        d.donorKey.toLowerCase().includes(q) ||
        d.donorDeviceId.toLowerCase().includes(q)
      );
    });
  }, [donors, donorSearch, donorAccountFilter]);

  const filteredRatings = useMemo(() => {
    const q = reviewSearch.trim().toLowerCase();
    return ratings.filter((r) => {
      if (reviewStarsFilter !== "all" && String(r.rating) !== reviewStarsFilter) {
        return false;
      }
      if (
        reviewCategoryFilter !== "all" &&
        r.categoryId !== reviewCategoryFilter
      ) {
        return false;
      }
      if (!q) return true;
      const foodTitle = (foodTitleById.get(r.foodItemId) ?? "").toLowerCase();
      return (
        foodTitle.includes(q) ||
        r.categoryNameAr.toLowerCase().includes(q) ||
        r.comment.toLowerCase().includes(q) ||
        r.tags.join(" ").toLowerCase().includes(q)
      );
    });
  }, [ratings, reviewSearch, reviewStarsFilter, reviewCategoryFilter, foodTitleById]);

  async function handleDeleteRating(r: FoodRatingRecord) {
    const ok = await confirm({
      title: "حذف هذا التقييم نهائياً؟",
      description:
        "سيتم حذف التقييم وإعادة احتساب متوسط التقييم للوجبة تلقائياً وفوراً في التطبيق.",
      confirmLabel: "نعم، حذف التقييم",
      cancelLabel: "إلغاء",
      tone: "danger",
    });
    if (!ok) return;
    setBusy(true);
    try {
      await adminFetch(`/api/ratings?id=${encodeURIComponent(r.id)}`, {
        method: "DELETE",
      });
      toast.success("تم الحذف", "تم حذف التقييم وتحديث متوسط الوجبة.");
      router.refresh();
    } catch (err) {
      toast.error(
        "تعذر حذف التقييم",
        err instanceof Error ? err.message : "حدث خطأ غير متوقع"
      );
    } finally {
      setBusy(false);
    }
  }

  const renderDonorLabel = (item: FoodItemRecord) => {
    const key = item.donorUid || item.donorDeviceId || "unknown";
    const summary = donorNameByKey.get(key);
    const name =
      item.donorDisplayName ||
      summary?.displayName ||
      (item.donorDeviceId
        ? `جهاز #${item.donorDeviceId.slice(0, 6)}`
        : `ناشر #${key.slice(0, 6)}`);
    const hasAccount = item.donorHasAccount || Boolean(summary?.hasAccount);
    return { name, hasAccount };
  };

  function handleExportCsv() {
    if (tab === "foods") {
      exportRowsToCsv(
        "etaam-rated-foods",
        [
          { header: "العنوان", value: (i) => i.title },
          { header: "التصنيف", value: (i) => i.categoryNameAr },
          { header: "الحاوية", value: (i) => i.binName },
          { header: "الناشر", value: (i) => renderDonorLabel(i).name },
          { header: "متوسط التقييم", value: (i) => i.averageRating },
          { header: "عدد التقييمات", value: (i) => i.ratingCount },
        ],
        sortedFoods
      );
    } else if (tab === "donors") {
      exportRowsToCsv(
        "etaam-donors",
        [
          { header: "الاسم", value: (d) => d.displayName },
          { header: "لديه حساب", value: (d) => (d.hasAccount ? "نعم" : "لا") },
          { header: "المنشورات", value: (d) => d.totalPublished },
          { header: "المستلمة", value: (d) => d.totalClaimed },
          { header: "متوسط التقييم", value: (d) => d.averageRating },
          { header: "عدد التقييمات", value: (d) => d.ratingCount },
        ],
        filteredDonors
      );
    } else {
      exportRowsToCsv(
        "etaam-reviews",
        [
          { header: "المعرف", value: (r) => r.id },
          { header: "الوجبة", value: (r) => foodTitleById.get(r.foodItemId) ?? r.foodItemId },
          { header: "التصنيف", value: (r) => r.categoryNameAr },
          { header: "التقييم", value: (r) => r.rating },
          { header: "الوسوم", value: (r) => r.tags.join(" | ") },
          { header: "التعليق", value: (r) => r.comment },
          { header: "التاريخ", value: (r) => r.createdAt },
        ],
        filteredRatings
      );
    }
  }

  return (
    <div className="space-y-6">
      {/* Main Section Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab("foods")}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border transition-all ${
            tab === "foods"
              ? "bg-etaam-primary text-white border-etaam-primary shadow-sm"
              : "bg-etaam-surface text-etaam-ink-muted border-etaam-border hover:bg-etaam-soft"
          }`}
        >
          <UtensilsCrossed className="h-4 w-4" />
          <span>فرز الأطعمة بالتقييم ({items.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setTab("donors")}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border transition-all ${
            tab === "donors"
              ? "bg-etaam-primary text-white border-etaam-primary shadow-sm"
              : "bg-etaam-surface text-etaam-ink-muted border-etaam-border hover:bg-etaam-soft"
          }`}
        >
          <Award className="h-4 w-4" />
          <span>أصحاب الطعام / الناشرون ({donors.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setTab("reviews")}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border transition-all ${
            tab === "reviews"
              ? "bg-etaam-primary text-white border-etaam-primary shadow-sm"
              : "bg-etaam-surface text-etaam-ink-muted border-etaam-border hover:bg-etaam-soft"
          }`}
        >
          <Star className="h-4 w-4" />
          <span>سجل التقييمات ({ratings.length})</span>
        </button>

        <button
          type="button"
          onClick={handleExportCsv}
          className="etaam-btn-secondary mr-auto"
        >
          <Download className="h-4 w-4" />
          <span>تصدير CSV</span>
        </button>
      </div>

      {tab === "foods" ? (
        <div className="space-y-5">
          {/* Sort & Filter Controls */}
          <div className="etaam-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-etaam-ink-muted mb-1">
                بحث سريع
              </label>
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-etaam-ink-muted absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={foodSearch}
                  onChange={(e) => setFoodSearch(e.target.value)}
                  placeholder="اسم الطعام، الحاوية، الناشر..."
                  className="etaam-input pr-8 py-2 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-etaam-ink-muted mb-1">
                ترتيب النتائج
              </label>
              <SearchableSelect
                size="sm"
                value={sortMode}
                onChange={(val) => setSortMode(val as SortMode)}
                options={[
                  { value: "highest_rating", label: "الأعلى تقييماً (★)" },
                  { value: "most_rated", label: "الأكثر عدداً في التقييمات" },
                  { value: "lowest_rating", label: "الأقل تقييماً (لمراقبة الجودة)" },
                ]}
                ariaLabel="ترتيب النتائج"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-etaam-ink-muted mb-1">
                تصفية بالتصنيف
              </label>
              <SearchableSelect
                size="sm"
                value={categoryFilter}
                onChange={setCategoryFilter}
                options={[
                  { value: "all", label: "جميع التصنيفات" },
                  ...categories.map((cat) => ({
                    value: cat.id,
                    label: cat.nameAr,
                  })),
                ]}
                ariaLabel="تصفية بالتصنيف"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-etaam-ink-muted mb-1">
                تصفية بالحاوية
              </label>
              <SearchableSelect
                size="sm"
                value={binFilter}
                onChange={setBinFilter}
                options={[
                  { value: "all", label: "جميع الحاويات" },
                  ...bins.map((bin) => ({
                    value: bin.id,
                    label: bin.name,
                    keywords: `${bin.name} ${bin.city} ${bin.neighborhood}`,
                  })),
                ]}
                ariaLabel="تصفية بالحاوية"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-etaam-ink-muted mb-1">
                تصفية بصاحب الطعام
              </label>
              <SearchableSelect
                size="sm"
                value={donorFilter}
                onChange={setDonorFilter}
                options={[
                  { value: "all", label: "جميع الناشرين" },
                  ...donors.map((d) => ({
                    value: d.donorKey,
                    label:
                      d.displayName ||
                      (d.donorDeviceId
                        ? `جهاز #${d.donorDeviceId.slice(0, 6)}`
                        : `ناشر #${d.donorKey.slice(0, 6)}`),
                  })),
                ]}
                ariaLabel="تصفية بصاحب الطعام"
              />
            </div>
          </div>

          {/* Sorted Foods Table */}
          <div className="etaam-card overflow-x-auto">
            {sortedFoods.length === 0 ? (
              <div className="p-10 text-center text-sm text-etaam-ink-muted">
                لا توجد أطعمة مطابقة لخيارات الفرز الحالية.
              </div>
            ) : (
              <table className="w-full text-sm text-right">
                <thead className="bg-etaam-soft/60 border-b border-etaam-border text-xs font-semibold text-etaam-ink-muted">
                  <tr>
                    <th className="py-3.5 px-5">الطعام</th>
                    <th className="py-3.5 px-4">التصنيف والحاوية</th>
                    <th className="py-3.5 px-4">صاحب الطعام (الناشر)</th>
                    <th className="py-3.5 px-5">التقييم</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-etaam-border/60">
                  {sortedFoods.map((item) => {
                    const donor = renderDonorLabel(item);
                    return (
                      <tr
                        key={item.id}
                        className="hover:bg-etaam-canvas/50 transition-colors"
                      >
                        <td className="py-3.5 px-5 font-semibold text-etaam-ink">
                          {item.title}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-etaam-ink-muted">
                          <span className="font-semibold text-etaam-ink">
                            {item.categoryNameAr}
                          </span>
                          <br />
                          {item.binName}
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="text-sm font-semibold text-etaam-ink">
                            {donor.name}
                          </p>
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                              donor.hasAccount
                                ? "text-etaam-primary"
                                : "text-etaam-amber"
                            }`}
                          >
                            {donor.hasAccount ? (
                              <>
                                <UserCheck className="h-3 w-3" />
                                <span>بحساب</span>
                              </>
                            ) : (
                              <>
                                <UserX className="h-3 w-3" />
                                <span>بدون حساب</span>
                              </>
                            )}
                          </span>
                        </td>
                        <td className="py-3.5 px-5 tabular-nums">
                          {item.ratingCount > 0 ? (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-etaam-amber-light text-etaam-amber font-bold text-xs">
                              <Star className="h-3.5 w-3.5 fill-current" />
                              <span>{item.averageRating.toFixed(1)}</span>
                              <span className="font-normal opacity-80">
                                ({item.ratingCount})
                              </span>
                            </span>
                          ) : (
                            <span className="text-xs text-etaam-ink-muted">
                              لا توجد تقييمات بعد
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      ) : tab === "donors" ? (
        <div className="space-y-4">
          <div className="etaam-card p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
            <div className="sm:col-span-8 relative">
              <Search className="h-4 w-4 text-etaam-ink-muted absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={donorSearch}
                onChange={(e) => setDonorSearch(e.target.value)}
                placeholder="بحث باسم الناشر أو معرف الجهاز / UID..."
                className="etaam-input pr-10"
              />
            </div>
            <div className="sm:col-span-4">
              <SearchableSelect
                value={donorAccountFilter}
                onChange={(val) =>
                  setDonorAccountFilter(
                    val as "all" | "with_account" | "without_account"
                  )
                }
                options={[
                  { value: "all", label: `كل الناشرين (${donors.length})` },
                  { value: "with_account", label: "بحساب مسجّل فقط" },
                  { value: "without_account", label: "بدون حساب فقط" },
                ]}
                ariaLabel="تصفية بحالة الحساب"
              />
            </div>
          </div>

          <div className="etaam-card overflow-x-auto">
            {filteredDonors.length === 0 ? (
              <div className="p-10 text-center text-sm text-etaam-ink-muted">
                لا يوجد ناشرون مطابقون للفلاتر المحددة.
              </div>
            ) : (
              <table className="w-full text-sm text-right">
                <thead className="bg-etaam-soft/60 border-b border-etaam-border text-xs font-semibold text-etaam-ink-muted">
                  <tr>
                    <th className="py-3.5 px-5">صاحب الطعام</th>
                    <th className="py-3.5 px-4">حالة الحساب</th>
                    <th className="py-3.5 px-4">المنشور / المستلم</th>
                    <th className="py-3.5 px-4">متوسط التقييم</th>
                    <th className="py-3.5 px-5">إجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-etaam-border/60">
                  {filteredDonors.map((d) => (
                  <tr
                    key={d.donorKey}
                    className="hover:bg-etaam-canvas/50 transition-colors"
                  >
                    <td className="py-3.5 px-5">
                      <p className="font-semibold text-etaam-ink">
                        {d.displayName || "متطوع بدون اسم"}
                      </p>
                      <p className="font-mono text-[11px] text-etaam-ink-muted">
                        {d.donorDeviceId
                          ? `جهاز #${d.donorDeviceId.slice(0, 8)}`
                          : `UID #${d.donorKey.slice(0, 8)}`}
                      </p>
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex px-2.5 py-1 rounded-full text-xs font-semibold ${
                          d.hasAccount
                            ? "bg-etaam-light text-etaam-primary"
                            : "bg-etaam-amber-light text-etaam-amber"
                        }`}
                      >
                        {d.hasAccount ? "بحساب مسجّل" : "بدون حساب"}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 tabular-nums text-xs">
                      <span className="font-bold text-etaam-ink">
                        {d.totalPublished}
                      </span>{" "}
                      منشور •{" "}
                      <span className="font-bold text-etaam-primary">
                        {d.totalClaimed}
                      </span>{" "}
                      مستلم
                    </td>
                    <td className="py-3.5 px-4 tabular-nums">
                      {d.ratingCount > 0 ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-etaam-amber-light text-etaam-amber font-bold text-xs">
                          <Star className="h-3.5 w-3.5 fill-current" />
                          <span>{d.averageRating.toFixed(1)}</span>
                          <span className="font-normal opacity-80">
                            ({d.ratingCount})
                          </span>
                        </span>
                      ) : (
                        <span className="text-xs text-etaam-ink-muted">—</span>
                      )}
                    </td>
                    <td className="py-3.5 px-5">
                      <button
                        type="button"
                        onClick={() => {
                          setDonorFilter(d.donorKey);
                          setTab("foods");
                        }}
                        className="text-xs font-semibold text-etaam-primary hover:underline"
                      >
                        عرض أطعمة الناشر
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="etaam-card p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
            <div className="sm:col-span-6 relative">
              <Search className="h-4 w-4 text-etaam-ink-muted absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={reviewSearch}
                onChange={(e) => setReviewSearch(e.target.value)}
                placeholder="بحث باسم الوجبة، التصنيف، الوسوم، أو الملاحظة..."
                className="etaam-input pr-10"
              />
            </div>
            <div className="sm:col-span-3">
              <SearchableSelect
                value={reviewStarsFilter}
                onChange={setReviewStarsFilter}
                options={[
                  { value: "all", label: "كل التقييمات (★)" },
                  { value: "5", label: "5 نجوم ★★★★★" },
                  { value: "4", label: "4 نجوم ★★★★" },
                  { value: "3", label: "3 نجوم ★★★" },
                  { value: "2", label: "نجمتان ★★" },
                  { value: "1", label: "نجمة واحدة ★" },
                ]}
                ariaLabel="تصفية بعدد النجوم"
              />
            </div>
            <div className="sm:col-span-3">
              <SearchableSelect
                value={reviewCategoryFilter}
                onChange={setReviewCategoryFilter}
                options={[
                  { value: "all", label: "كل التصنيفات" },
                  ...categories.map((c) => ({ value: c.id, label: c.nameAr })),
                ]}
                ariaLabel="تصفية بتصنيف التقييم"
              />
            </div>
          </div>

          <div className="etaam-card overflow-x-auto">
            {filteredRatings.length === 0 ? (
              <div className="p-10 text-center text-sm text-etaam-ink-muted">
                {ratings.length === 0
                  ? "لا توجد تقييمات مسجلة بعد. ستظهر هنا فور تقييم المستفيدين للوجبات بعد الاستلام."
                  : "لا توجد تقييمات مطابقة للفلاتر المحددة."}
              </div>
            ) : (
              <table className="w-full text-sm text-right">
                <thead className="bg-etaam-soft/60 border-b border-etaam-border text-xs font-semibold text-etaam-ink-muted">
                  <tr>
                    <th className="py-3.5 px-5">الوجبة</th>
                    <th className="py-3.5 px-4">التصنيف</th>
                    <th className="py-3.5 px-4">النجوم</th>
                    <th className="py-3.5 px-4">الوسوم</th>
                    <th className="py-3.5 px-4">الملاحظة</th>
                    <th className="py-3.5 px-5">إجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-etaam-border/60">
                  {filteredRatings.map((r) => (
                    <tr key={r.id}>
                      <td className="py-3.5 px-5 font-semibold text-etaam-ink">
                        {foodTitleById.get(r.foodItemId) || r.foodItemId}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-etaam-ink-muted">
                        {r.categoryNameAr}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-etaam-amber tabular-nums">
                        ★ {r.rating}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-etaam-ink-muted">
                        {r.tags.length > 0 ? r.tags.join(" • ") : "—"}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-etaam-ink-muted">
                        {r.comment || "—"}
                      </td>
                      <td className="py-3.5 px-5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDeleteRating(r)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-etaam-danger hover:bg-etaam-danger-light px-2.5 py-1.5 rounded-lg transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>حذف</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
