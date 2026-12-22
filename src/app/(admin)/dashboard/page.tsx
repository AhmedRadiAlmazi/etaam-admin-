import Link from "next/link";
import {
  MapPin,
  Snowflake,
  UtensilsCrossed,
  Flag,
  Users,
  Plus,
  ArrowUpLeft,
  Clock,
  AlertTriangle,
  Flame,
  BarChart3,
  CheckCircle2,
} from "lucide-react";
import { requireAdminSession } from "@/lib/firebase/session";
import {
  getDashboardStats,
  getMealActivitySeries,
  listBins,
  listRecentFoodItems,
} from "@/lib/services/admin-data.service";
import { StemAndBeadChart } from "@/components/StemAndBeadChart";
import { FOOD_STATUS_LABELS_AR, type FoodItemStatus } from "@/types";

export const dynamic = "force-dynamic";

const STATUS_BADGE_STYLES: Record<FoodItemStatus, string> = {
  available: "bg-etaam-light text-etaam-accent-text",
  pending_deposit: "etaam-pill-warn",
  claimed: "etaam-pill-good",
  expired: "bg-etaam-soft text-etaam-ink-muted",
  reported: "etaam-pill-bad",
  deleted: "etaam-pill-bad",
};

export default async function DashboardPage() {
  await requireAdminSession();
  const [stats, bins, recentFood, mealSeries] = await Promise.all([
    getDashboardStats(),
    listBins(6),
    listRecentFoodItems(6),
    getMealActivitySeries(),
  ]);

  const coolingRatio =
    stats.totalBins > 0
      ? Math.round((stats.cooledBins / stats.totalBins) * 100)
      : 0;

  const totalHandled = stats.availableFood + stats.claimedFood;
  const claimedRatio =
    totalHandled > 0 ? Math.round((stats.claimedFood / totalHandled) * 100) : 0;

  return (
    <div className="etaam-enter space-y-6">
      {!stats.isLiveFirebase ? (
        <div className="rounded-2xl bg-etaam-danger-light border border-etaam-danger/25 p-4 text-sm text-etaam-danger flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
          <div>
            <strong>مطلوب إعداد Firebase Admin SDK:</strong> أضف متغيرات{" "}
            <code>FIREBASE_ADMIN_*</code> في <code>.env.local</code> ثم أعد
            تشغيل الخادم لعرض البيانات الحقيقية.
          </div>
        </div>
      ) : null}

      {/* Ignara-Style Greeting Header */}
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-medium text-etaam-ink-muted mb-1">
            أهلاً بك، فريق عمليات إطعام
          </p>
          <h1 className="font-display text-[26px] sm:text-[32px] font-bold text-etaam-ink tracking-tight leading-tight">
            إطعام اليوم
          </h1>
          <p className="text-[12.5px] text-etaam-ink-muted mt-1 leading-relaxed tabular-nums">
            {stats.availableFood} وجبات متاحة · {stats.pendingDepositFood}{" "}
            بانتظار الإيداع · {stats.openReports} بلاغ مفتوح · {stats.totalBins}{" "}
            حاوية نشطة.
          </p>
        </div>

        {/* Exact Ignara Mobile 50/50 Equal Action Buttons */}
        <div className="grid grid-cols-2 gap-2.5 w-full sm:w-auto sm:flex sm:items-center shrink-0">
          <Link href="/analytics" className="etaam-btn-secondary w-full sm:w-auto h-11 sm:h-10">
            <BarChart3 className="h-4 w-4 text-etaam-ink-muted shrink-0" />
            <span>تقرير الأثر</span>
          </Link>
          <Link href="/bins" className="etaam-btn-primary w-full sm:w-auto h-11 sm:h-10">
            <Plus className="h-4 w-4 shrink-0" />
            <span>حاوية جديدة</span>
          </Link>
        </div>
      </header>

      {/* Exact Ignara 2x2 Mobile / 4-Column Desktop KPI Cards */}
      <section className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        {/* Card 1: Hero Ember Card */}
        <div className="etaam-ember-card p-3.5 sm:p-5 flex flex-col justify-between min-h-[130px] sm:min-h-[146px]">
          <div className="flex items-center gap-1.5 text-white/90 min-w-0">
            <Flame className="h-3.5 w-3.5 shrink-0" />
            <span className="text-[11px] sm:text-xs font-semibold truncate">
              الوجبات المستلمة
            </span>
          </div>

          <p className="font-display text-[26px] sm:text-4xl font-bold text-white tabular-nums tracking-tight leading-none my-1.5">
            {stats.claimedFood}
          </p>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5 text-[10px] sm:text-[11px] font-bold">
              <span className="inline-flex items-center rounded-full bg-black/20 px-2 py-0.5 text-white tabular-nums">
                {stats.availableFood} متاحة
              </span>
              <span className="text-white/85 tabular-nums">
                {claimedRatio}% إنجاز
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-black/20 overflow-hidden">
              <div
                className="h-full rounded-full bg-white transition-all duration-500"
                style={{ width: `${Math.max(claimedRatio, 8)}%` }}
              />
            </div>
          </div>
        </div>

        {/* Card 2: Matte Charcoal/Stone — Total Bins */}
        <div className="etaam-card etaam-card-interactive p-3.5 sm:p-5 flex flex-col justify-between min-h-[130px] sm:min-h-[146px]">
          <div className="flex items-center gap-1.5 text-etaam-ink-muted min-w-0">
            <MapPin className="h-3.5 w-3.5 shrink-0" />
            <span className="text-[11px] sm:text-xs font-medium truncate">
              الحاويات
            </span>
          </div>
          <p className="font-display text-[26px] sm:text-4xl font-bold text-etaam-ink tabular-nums tracking-tight leading-none my-1.5">
            {stats.totalBins}
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="etaam-pill-info inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] sm:text-[11px] font-bold tabular-nums">
              <Snowflake className="h-2.5 w-2.5" />
              <span>{stats.cooledBins} مبردة</span>
            </span>
          </div>
        </div>

        {/* Card 3: Matte Charcoal/Stone — Installed Devices */}
        <div className="etaam-card etaam-card-interactive p-3.5 sm:p-5 flex flex-col justify-between min-h-[130px] sm:min-h-[146px]">
          <div className="flex items-center gap-1.5 text-etaam-ink-muted min-w-0">
            <Users className="h-3.5 w-3.5 shrink-0" />
            <span className="text-[11px] sm:text-xs font-medium truncate">
              الأجهزة المثبّتة
            </span>
          </div>
          <p className="font-display text-[26px] sm:text-4xl font-bold text-etaam-ink tabular-nums tracking-tight leading-none my-1.5">
            {stats.installedDevices}
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="etaam-pill-good inline-flex items-center rounded-full px-2 py-0.5 text-[10px] sm:text-[11px] font-bold tabular-nums">
              {stats.activeDevicesLast7Days} نشط
            </span>
          </div>
        </div>

        {/* Card 4: Matte Charcoal/Stone — Open Reports */}
        <div className="etaam-card etaam-card-interactive p-3.5 sm:p-5 flex flex-col justify-between min-h-[130px] sm:min-h-[146px]">
          <div className="flex items-center gap-1.5 text-etaam-ink-muted min-w-0">
            <Flag className="h-3.5 w-3.5 shrink-0" />
            <span className="text-[11px] sm:text-xs font-medium truncate">
              البلاغات
            </span>
          </div>
          <p
            className={`font-display text-[26px] sm:text-4xl font-bold tabular-nums tracking-tight leading-none my-1.5 ${
              stats.openReports > 0 ? "text-etaam-danger" : "text-etaam-ink"
            }`}
          >
            {stats.openReports}
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] sm:text-[11px] font-bold ${
                stats.openReports > 0 ? "etaam-pill-bad" : "etaam-pill-good"
              }`}
            >
              {stats.openReports > 0 ? "مفتوحة" : "مستقر"}
            </span>
          </div>
        </div>
      </section>

      {/* Signature Ignara Stem-and-Bead Activity Chart */}
      <StemAndBeadChart series={mealSeries} />

      {/* Clean Matte 2-Column Live Operational Panels */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Latest Surplus Food */}
        <div className="lg:col-span-7 etaam-card p-6 flex flex-col">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="font-display font-bold text-[16px] text-etaam-ink">
                آخر إعلانات الطعام
              </h3>
              <p className="text-xs text-etaam-ink-muted mt-0.5">
                أحدث الوجبات المسجلة وحالتها اللحظية
              </p>
            </div>
            <Link
              href="/food"
              className="h-8 w-8 rounded-full bg-etaam-soft border border-etaam-border flex items-center justify-center text-etaam-ink-muted hover:text-etaam-ink hover:bg-etaam-card-3 transition-colors"
              title="عرض الكل"
            >
              <ArrowUpLeft className="h-4 w-4" />
            </Link>
          </div>

          {recentFood.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-12 px-4 rounded-2xl bg-etaam-soft/50 border border-dashed border-etaam-border-2">
              <UtensilsCrossed className="h-6 w-6 text-etaam-ink-muted mb-2.5" />
              <p className="text-sm font-bold text-etaam-ink">
                لا توجد إعلانات طعام منشورة حتى الآن
              </p>
              <p className="text-xs text-etaam-ink-muted mt-1 max-w-sm">
                بمجرد نشر أول وجبة من تطبيق إطعام ستظهر هنا تلقائياً.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-etaam-border">
              {recentFood.slice(0, 6).map((item) => (
                <div
                  key={item.id}
                  className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3 hover:bg-etaam-soft/35 -mx-2 px-2 rounded-xl transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-9 w-9 rounded-xl bg-etaam-soft border border-etaam-border text-etaam-primary flex items-center justify-center shrink-0">
                      <UtensilsCrossed className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-etaam-ink truncate">
                        {item.title}
                      </p>
                      <p className="text-xs text-etaam-ink-muted mt-0.5 truncate">
                        {item.categoryNameAr} · {item.binName}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                      STATUS_BADGE_STYLES[item.status]
                    }`}
                  >
                    {FOOD_STATUS_LABELS_AR[item.status]}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Live Smart Bins Panel (Matte Charcoal — matching Ignara panels) */}
        <div className="lg:col-span-5 etaam-card p-6 flex flex-col">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="font-display font-bold text-[16px] text-etaam-ink">
                شبكة الحاويات الذكية
              </h3>
              <p className="text-xs text-etaam-ink-muted mt-0.5">
                جاهزية التبريد والتوزيع في الأحياء
              </p>
            </div>
            <Link
              href="/bins"
              className="h-8 w-8 rounded-full bg-etaam-soft border border-etaam-border flex items-center justify-center text-etaam-ink-muted hover:text-etaam-ink hover:bg-etaam-card-3 transition-colors"
              title="فتح الخريطة"
            >
              <ArrowUpLeft className="h-4 w-4" />
            </Link>
          </div>

          <div className="rounded-xl bg-etaam-soft/75 border border-etaam-border p-3.5 mb-4">
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="font-semibold text-etaam-ink-2 flex items-center gap-1.5">
                <Snowflake className="h-3.5 w-3.5 text-etaam-cooling" />
                نسبة تغطية التبريد
              </span>
              <span className="font-extrabold text-etaam-ink tabular-nums">
                {coolingRatio}%
              </span>
            </div>
            <div className="h-2 rounded-full bg-etaam-card-3 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${Math.max(coolingRatio, 6)}%`,
                  backgroundImage: "var(--etaam-grad)",
                }}
              />
            </div>
          </div>

          <div className="divide-y divide-etaam-border flex-1">
            {bins.slice(0, 5).map((bin) => (
              <div
                key={bin.id}
                className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-etaam-ink truncate">
                    {bin.name}
                  </p>
                  <p className="text-xs text-etaam-ink-muted truncate">
                    {bin.city} {bin.neighborhood ? `— ${bin.neighborhood}` : ""}
                  </p>
                </div>
                <span
                  className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                    bin.hasCooling
                      ? "etaam-pill-info"
                      : "bg-etaam-soft text-etaam-ink-2"
                  }`}
                >
                  {bin.hasCooling ? (
                    <>
                      <Snowflake className="h-3 w-3" />
                      <span>مبردة</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-3 w-3" />
                      <span>عادية</span>
                    </>
                  )}
                </span>
              </div>
            ))}

            {bins.length === 0 ? (
              <div className="text-center py-8 text-xs text-etaam-ink-muted flex flex-col items-center gap-2">
                <Clock className="h-5 w-5" />
                <span>لا توجد حاويات مسجلة بعد.</span>
              </div>
            ) : null}
          </div>
        </div>
      </section>
    </div>
  );
}
