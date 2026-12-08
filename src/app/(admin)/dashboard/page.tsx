import Link from "next/link";
import {
  MapPin,
  Snowflake,
  UtensilsCrossed,
  CheckCircle2,
  Flag,
  Tags,
  Users,
  Plus,
  ArrowUpLeft,
  Clock,
  AlertTriangle,
  Sparkles,
} from "lucide-react";
import { AdminPageFrame } from "@/components/AdminPageFrame";
import { requireAdminSession } from "@/lib/firebase/session";
import {
  getDashboardStats,
  listBins,
  listRecentFoodItems,
} from "@/lib/services/admin-data.service";
import { FOOD_STATUS_LABELS_AR, type FoodItemStatus } from "@/types";

export const dynamic = "force-dynamic";

const STATUS_BADGE_STYLES: Record<FoodItemStatus, string> = {
  available: "bg-etaam-light text-etaam-primary",
  pending_deposit: "bg-etaam-amber-light text-etaam-amber",
  claimed: "bg-etaam-cooling-light text-etaam-cooling",
  expired: "bg-etaam-soft text-etaam-ink-muted",
  reported: "bg-etaam-danger-light text-etaam-danger",
  deleted: "bg-rose-500/15 text-rose-600 dark:text-rose-400",
};

function Sparkline({ stroke }: { stroke: string }) {
  return (
    <svg
      viewBox="0 0 120 28"
      fill="none"
      className="w-full h-7 mt-3 opacity-85"
      preserveAspectRatio="none"
    >
      <path
        d="M2 22 C 18 20, 24 12, 38 15 C 52 18, 60 8, 76 11 C 92 14, 102 4, 118 6"
        stroke={stroke}
        strokeWidth="2.5"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

export default async function DashboardPage() {
  await requireAdminSession();
  const [stats, bins, recentFood] = await Promise.all([
    getDashboardStats(),
    listBins(5),
    listRecentFoodItems(6),
  ]);

  const coolingRatio =
    stats.totalBins > 0
      ? Math.round((stats.cooledBins / stats.totalBins) * 100)
      : 0;

  return (
    <AdminPageFrame
      title="لوحة الإحصائيات والعمليات"
      subtitle="متابعة حية لأثر منصة إطعام، جاهزية الحاويات المبردة، وسلامة الإعلانات من Cloud Firestore"
      actions={
        <>
          <Link href="/bins" className="etaam-btn-primary">
            <Plus className="h-4 w-4" />
            <span>إضافة حاوية</span>
          </Link>
          <Link href="/food" className="etaam-btn-secondary">
            <span>مراجعة الإعلانات</span>
          </Link>
        </>
      }
    >
      {!stats.isLiveFirebase ? (
        <div className="mb-6 rounded-2xl bg-etaam-danger-light border border-etaam-danger/25 p-4 text-sm text-etaam-danger flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
          <div>
            <strong>مطلوب إعداد Firebase Admin SDK:</strong> أضف متغيرات{" "}
            <code>FIREBASE_ADMIN_*</code> في <code>.env.local</code> ثم أعد
            تشغيل الخادم لعرض البيانات الحقيقية.
          </div>
        </div>
      ) : null}

      {/* Editorial Sunset Coral & Midnight Indigo Hero Banner */}
      <section className="etaam-brand-surface relative overflow-hidden rounded-[28px] p-6 sm:p-9 text-white shadow-etaam-lg mb-7">
        <div className="absolute inset-0 etaam-pattern-overlay pointer-events-none" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-7">
          <div className="max-w-xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/15 px-3.5 py-1 text-xs font-bold text-amber-200 mb-3.5">
              <span className="relative flex h-2 w-2">
                <span className="etaam-pulse-ring absolute inline-flex h-full w-full rounded-full bg-orange-400" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-orange-400" />
              </span>
              <span>
                {stats.isLiveFirebase
                  ? "متصل مباشرة بقاعدة بيانات إطعام الحية"
                  : "بانتظار ربط قاعدة البيانات"}
              </span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-black leading-snug">
              نشارك الفائض،{" "}
              <span className="text-amber-300">ونصنع الأثر بكرامة</span>
            </h2>
            <p className="text-sm text-indigo-100/85 mt-2.5 leading-relaxed">
              راقب توزيع الحاويات العادية والمبردة، وتابع انسيابية الإيداع
              والاستلام واستجابة البلاغات لحظة بلحظة.
            </p>
            <div className="flex flex-wrap items-center gap-3 mt-5">
              <Link href="/bins" className="etaam-btn-primary text-xs py-2.5 px-5">
                <Sparkles className="h-4 w-4" />
                <span>استكشف الخزائن الذكية</span>
              </Link>
              <Link
                href="/food"
                className="inline-flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/18 border border-white/20 px-4 py-2.5 text-xs font-bold text-white transition-all"
              >
                <span>إدارة الفائض الغذائي</span>
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3.5 shrink-0">
            <div className="rounded-2xl bg-white/10 border border-white/15 px-5 py-4 backdrop-blur-md">
              <p className="text-xs text-indigo-100/80 font-medium">
                وجبات متاحة الآن
              </p>
              <p className="font-display text-3xl sm:text-4xl font-black tabular-nums mt-1 text-white">
                {stats.availableFood}
              </p>
              <p className="text-[11px] text-orange-300 font-semibold mt-1 tabular-nums">
                {stats.pendingDepositFood} بانتظار الإيداع
              </p>
            </div>
            <div className="rounded-2xl bg-white/10 border border-white/15 px-5 py-4 backdrop-blur-md">
              <p className="text-xs text-indigo-100/80 font-medium">
                وجبات تم استلامها
              </p>
              <p className="font-display text-3xl sm:text-4xl font-black tabular-nums mt-1 text-amber-300">
                {stats.claimedFood}
              </p>
              <p className="text-[11px] text-sky-300 font-semibold mt-1">
                أثر مجتمعي موثق
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 4 Pastel-Tinted (Light) / Obsidian Glow (Dark) KPI Cards with Sparklines */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-7">
        <div className="etaam-card etaam-card-interactive kpi-peach p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-bold text-etaam-ink-muted">
                إجمالي الحاويات النشطة
              </p>
              <p className="font-display text-3xl font-black text-etaam-ink tabular-nums mt-2">
                {stats.totalBins}
              </p>
              <p className="text-xs text-etaam-primary font-bold mt-1.5 tabular-nums">
                {stats.cooledBins} حاوية مبردة ({coolingRatio}%)
              </p>
            </div>
            <div className="h-11 w-11 rounded-2xl bg-orange-500/15 text-etaam-primary flex items-center justify-center shrink-0">
              <MapPin className="h-5 w-5" />
            </div>
          </div>
          <Sparkline stroke="#F97316" />
        </div>

        <div className="etaam-card etaam-card-interactive kpi-indigo p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-bold text-etaam-ink-muted">
                الأجهزة المثبّتة ({stats.activeDevicesLast7Days} نشط)
              </p>
              <p className="font-display text-3xl font-black text-etaam-ink tabular-nums mt-2">
                {stats.installedDevices}
              </p>
              <p className="text-xs text-etaam-indigo font-bold mt-1.5 tabular-nums">
                {stats.devicesWithAccount} بحساب • {stats.devicesWithoutAccount} بدون حساب
              </p>
            </div>
            <div className="h-11 w-11 rounded-2xl bg-indigo-500/15 text-etaam-indigo flex items-center justify-center shrink-0">
              <Users className="h-5 w-5" />
            </div>
          </div>
          <Sparkline stroke="#6366F1" />
        </div>

        <div className="etaam-card etaam-card-interactive kpi-sky p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-bold text-etaam-ink-muted">
                البلاغات المفتوحة
              </p>
              <p
                className={`font-display text-3xl font-black tabular-nums mt-2 ${
                  stats.openReports > 0 ? "text-etaam-danger" : "text-etaam-ink"
                }`}
              >
                {stats.openReports}
              </p>
              <p className="text-xs text-etaam-cooling font-bold mt-1.5">
                {stats.openReports > 0 ? "تحتاج مراجعة سريعة" : "النظام آمن ومستقر"}
              </p>
            </div>
            <div className="h-11 w-11 rounded-2xl bg-sky-500/15 text-etaam-cooling flex items-center justify-center shrink-0">
              <Flag className="h-5 w-5" />
            </div>
          </div>
          <Sparkline stroke="#0EA5E9" />
        </div>

        <div className="etaam-card etaam-card-interactive kpi-gold p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-bold text-etaam-ink-muted">
                تصنيفات الطعام المفعّلة
              </p>
              <p className="font-display text-3xl font-black text-etaam-ink tabular-nums mt-2">
                {stats.activeCategories}
              </p>
              <p className="text-xs text-etaam-amber font-bold mt-1.5">
                مرتبطة بضوابط الصلاحية والتبريد
              </p>
            </div>
            <div className="h-11 w-11 rounded-2xl bg-amber-500/15 text-etaam-amber flex items-center justify-center shrink-0">
              <Tags className="h-5 w-5" />
            </div>
          </div>
          <Sparkline stroke="#F59E0B" />
        </div>
      </section>

      {/* Asymmetric 2-Column Live Operational Pulse */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Surplus Food List */}
        <div className="lg:col-span-7 etaam-card p-6 flex flex-col">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="font-display font-extrabold text-lg text-etaam-ink">
                قائمة الفائض الغذائي المباشرة
              </h3>
              <p className="text-xs text-etaam-ink-muted mt-0.5">
                آخر الإعلانات المسجلة من تطبيق إطعام مع حالتها اللحظية
              </p>
            </div>
            <Link
              href="/food"
              className="inline-flex items-center gap-1 text-xs font-bold text-etaam-primary hover:underline"
            >
              <span>عرض الكل</span>
              <ArrowUpLeft className="h-3.5 w-3.5" />
            </Link>
          </div>

          {recentFood.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-12 px-4 rounded-2xl bg-etaam-canvas/70 border border-dashed border-etaam-border">
              <div className="h-12 w-12 rounded-2xl bg-etaam-light text-etaam-primary flex items-center justify-center shadow-sm mb-3">
                <UtensilsCrossed className="h-5 w-5" />
              </div>
              <p className="text-sm font-bold text-etaam-ink">
                لا توجد إعلانات طعام منشورة حتى الآن
              </p>
              <p className="text-xs text-etaam-ink-muted mt-1 max-w-sm leading-relaxed">
                بمجرد نشر أول وجبة من تطبيق إطعام وتأكيد وضعها في الحاوية ستظهر
                هنا تلقائياً مع حالتها ووقت صلاحيتها.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {recentFood.slice(0, 6).map((item) => (
                <div
                  key={item.id}
                  className="p-3.5 rounded-2xl border border-etaam-border/80 bg-etaam-canvas/45 hover:bg-etaam-soft/60 transition-colors flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-11 w-11 rounded-xl bg-etaam-light text-etaam-primary flex items-center justify-center shrink-0">
                      <UtensilsCrossed className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-etaam-ink truncate">
                        {item.title}
                      </p>
                      <p className="text-xs text-etaam-ink-muted mt-0.5 truncate">
                        {item.categoryNameAr} • {item.binName}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 px-3 py-1 rounded-full text-xs font-bold ${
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

        {/* Midnight Indigo Live Smart Bins Card (Matching Approved Mockup) */}
        <div className="lg:col-span-5 etaam-brand-surface rounded-[24px] p-6 text-white shadow-etaam-lg flex flex-col relative overflow-hidden">
          <div className="absolute inset-0 etaam-pattern-overlay opacity-70 pointer-events-none" />
          <div className="relative z-10 flex items-center justify-between mb-5">
            <div>
              <h3 className="font-display font-extrabold text-lg text-white">
                الخزائن الذكية المباشرة
              </h3>
              <p className="text-xs text-indigo-100/75 mt-0.5">
                توزيع الحاويات المبردة (4°C) والعادية في الأحياء
              </p>
            </div>
            <Link
              href="/bins"
              className="inline-flex items-center gap-1 text-xs font-bold text-amber-300 hover:text-amber-200"
            >
              <span>الخريطة</span>
              <ArrowUpLeft className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="relative z-10 rounded-2xl bg-white/10 border border-white/15 p-4 mb-5 backdrop-blur-sm">
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="font-bold text-white flex items-center gap-1.5">
                <Snowflake className="h-4 w-4 text-sky-300" />
                نسبة تغطية التبريد الذكي
              </span>
              <span className="font-extrabold text-sky-300 tabular-nums">
                {coolingRatio}%
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-l from-sky-400 to-orange-400 transition-all duration-500"
                style={{ width: `${Math.max(coolingRatio, 6)}%` }}
              />
            </div>
          </div>

          <div className="relative z-10 space-y-2.5 flex-1">
            {bins.slice(0, 5).map((bin) => (
              <div
                key={bin.id}
                className="flex items-center justify-between gap-3 rounded-2xl bg-white/[0.08] border border-white/12 px-4 py-3 hover:bg-white/[0.14] transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white truncate">
                    {bin.name}
                  </p>
                  <p className="text-xs text-indigo-100/70 truncate">
                    {bin.city} {bin.neighborhood ? `— ${bin.neighborhood}` : ""}
                  </p>
                </div>
                <span
                  className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                    bin.hasCooling
                      ? "bg-sky-400/20 text-sky-200 border border-sky-300/25"
                      : "bg-orange-400/20 text-orange-200 border border-orange-300/25"
                  }`}
                >
                  {bin.hasCooling ? (
                    <>
                      <Snowflake className="h-3 w-3" />
                      <span>4°C مبردة</span>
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
              <div className="text-center py-8 text-xs text-indigo-100/75 flex flex-col items-center gap-2">
                <Clock className="h-5 w-5" />
                <span>لا توجد حاويات مسجلة بعد.</span>
              </div>
            ) : null}
          </div>
        </div>
      </section>
    </AdminPageFrame>
  );
}
