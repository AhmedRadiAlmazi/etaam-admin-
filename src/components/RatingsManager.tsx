"use client";

import { useMemo, useState } from "react";
import { Star, Award, UtensilsCrossed, ArrowUpDown, UserCheck, UserX } from "lucide-react";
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
  const [tab, setTab] = useState<"foods" | "donors" | "reviews">("foods");
  const [sortMode, setSortMode] = useState<SortMode>("highest_rating");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [binFilter, setBinFilter] = useState<string>("all");
  const [donorFilter, setDonorFilter] = useState<string>("all");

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
    const filtered = items.filter((item) => {
      if (categoryFilter !== "all" && item.categoryId !== categoryFilter) {
        return false;
      }
      if (binFilter !== "all" && item.binId !== binFilter) return false;
      if (donorFilter !== "all") {
        const key = item.donorUid || item.donorDeviceId || "unknown";
        if (key !== donorFilter) return false;
      }
      return true;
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
  }, [items, categoryFilter, binFilter, donorFilter, sortMode]);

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
      </div>

      {tab === "foods" ? (
        <div className="space-y-5">
          {/* Sort & Filter Controls */}
          <div className="etaam-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-etaam-ink-muted mb-1">
                ترتيب النتائج
              </label>
              <div className="relative">
                <ArrowUpDown className="h-3.5 w-3.5 text-etaam-ink-muted absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as SortMode)}
                  className="etaam-input pr-8 text-xs"
                >
                  <option value="highest_rating">الأعلى تقييماً (★)</option>
                  <option value="most_rated">الأكثر عدداً في التقييمات</option>
                  <option value="lowest_rating">الأقل تقييماً (لمراقبة الجودة)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-etaam-ink-muted mb-1">
                تصفية بالتصنيف
              </label>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="etaam-input text-xs"
              >
                <option value="all">جميع التصنيفات</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.nameAr}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-etaam-ink-muted mb-1">
                تصفية بالحاوية
              </label>
              <select
                value={binFilter}
                onChange={(e) => setBinFilter(e.target.value)}
                className="etaam-input text-xs"
              >
                <option value="all">جميع الحاويات</option>
                {bins.map((bin) => (
                  <option key={bin.id} value={bin.id}>
                    {bin.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-etaam-ink-muted mb-1">
                تصفية بصاحب الطعام
              </label>
              <select
                value={donorFilter}
                onChange={(e) => setDonorFilter(e.target.value)}
                className="etaam-input text-xs"
              >
                <option value="all">جميع الناشرين</option>
                {donors.map((d) => (
                  <option key={d.donorKey} value={d.donorKey}>
                    {d.displayName ||
                      (d.donorDeviceId
                        ? `جهاز #${d.donorDeviceId.slice(0, 6)}`
                        : `ناشر #${d.donorKey.slice(0, 6)}`)}
                  </option>
                ))}
              </select>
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
        <div className="etaam-card overflow-x-auto">
          {donors.length === 0 ? (
            <div className="p-10 text-center text-sm text-etaam-ink-muted">
              لا يوجد ناشرون مسجلون بعد.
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
                {donors.map((d) => (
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
      ) : (
        <div className="etaam-card overflow-x-auto">
          {ratings.length === 0 ? (
            <div className="p-10 text-center text-sm text-etaam-ink-muted">
              لا توجد تقييمات مسجلة بعد. ستظهر هنا فور تقييم المستفيدين للوجبات بعد الاستلام.
            </div>
          ) : (
            <table className="w-full text-sm text-right">
              <thead className="bg-etaam-soft/60 border-b border-etaam-border text-xs font-semibold text-etaam-ink-muted">
                <tr>
                  <th className="py-3.5 px-5">الوجبة</th>
                  <th className="py-3.5 px-4">التصنيف</th>
                  <th className="py-3.5 px-4">النجوم</th>
                  <th className="py-3.5 px-4">الوسوم</th>
                  <th className="py-3.5 px-5">الملاحظة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-etaam-border/60">
                {ratings.map((r) => (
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
                    <td className="py-3.5 px-5 text-xs text-etaam-ink-muted">
                      {r.comment || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
