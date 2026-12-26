"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AnimatePresence,
  motion,
  useInView,
  useScroll,
  useSpring,
} from "framer-motion";
import {
  ArrowLeft,
  Bell,
  CheckCircle2,
  Clock,
  Compass,
  Download,
  HeartHandshake,
  LayoutDashboard,
  MapPin,
  MessageCircle,
  PlusCircle,
  ShieldCheck,
  Snowflake,
  UtensilsCrossed,
  Check,
} from "lucide-react";
import { EtaamLogo } from "./EtaamLogo";
import { ThemeToggle } from "./ThemeProvider";
import { ApkDownloadSection } from "./ApkDownloadSection";
import {
  ETAAM_WHATSAPP_DISPLAY,
  FaqSection,
  PartnersSection,
  buildWhatsAppUrl,
} from "./LandingExtras";
import type { MobileReleaseInfo } from "@/lib/services/mobile-release.service";
import type { PublicImpactStats } from "@/lib/services/public-stats.service";

const FALLBACK_RELEASE: MobileReleaseInfo = {
  latestVersion: null,
  latestBuildNumber: null,
  apkUrl: null,
  apkSizeBytes: null,
  apkSizeLabel: null,
  releaseNotesAr: null,
  updatedAtIso: null,
  available: false,
};

const FALLBACK_STATS: PublicImpactStats = {
  binsCount: 0,
  coolingBinsCount: 0,
  claimedMealsCount: 0,
  availableMealsCount: 0,
  partnersCount: 0,
  hasLiveStats: false,
};

const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];

function AnimatedCounter({
  target,
  prefix = "",
  suffix = "",
}: {
  target: number;
  prefix?: string;
  suffix?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-60px" });
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (!inView) return;
    const duration = 1200;
    const start = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.round(eased * target));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [inView, target]);

  return (
    <span ref={ref} className="tabular-nums">
      {prefix}
      {value.toLocaleString("en-US")}
      {suffix}
    </span>
  );
}

type AppPreviewTab = "home" | "map" | "publish";

const PREVIEW_TABS: {
  id: AppPreviewTab;
  label: string;
  title: string;
  desc: string;
  icon: typeof Compass;
}[] = [
    {
      id: "home",
      label: "الرئيسية",
      title: "أقرب حاوية والوجبات المتاحة لحظياً",
      desc: "يعرض التطبيق فور فتحه أقرب حاوية لك مع المسافة الدقيقة وحالة التبريد وقائمة الوجبات الطازجة المتوفرة الآن دون تسجيل دخول.",
      icon: Compass,
    },
    {
      id: "map",
      label: "الخريطة الحية",
      title: "توزيع حاويات الحي المبردة والعادية",
      desc: "استعرض توزيع الحاويات حولك على خريطة تفاعلية، وميّز بين الحاويات المبردة للأطعمة المطبوخة والعادية للمخبوزات والتمور.",
      icon: MapPin,
    },
    {
      id: "publish",
      label: "مشاركة وجبة",
      title: "شارك فائض الطعام خلال 15 ثانية بأمان",
      desc: "اختر التصنيف والتقط صورة سريعة؛ يتحقق النظام تلقائياً من حاجة الطعام للتبريد ويرشدك لأقرب حاوية مناسبة لحفظ النعمة.",
      icon: PlusCircle,
    },
  ];

export function LandingShowcase({
  latestRelease = FALLBACK_RELEASE,
  impactStats = FALLBACK_STATS,
}: {
  latestRelease?: MobileReleaseInfo;
  impactStats?: PublicImpactStats;
}) {
  const [activeTab, setActiveTab] = useState<AppPreviewTab>("home");
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 28,
    restDelta: 0.001,
  });

  const activePreview =
    PREVIEW_TABS.find((t) => t.id === activeTab) ?? PREVIEW_TABS[0];

  return (
    <div className="min-h-[100dvh] bg-etaam-canvas text-etaam-ink relative overflow-x-clip">
      {/* Top Scroll Progress Line */}
      <motion.div
        style={{ scaleX }}
        className="fixed top-0 left-0 right-0 h-[3px] bg-gradient-to-l from-etaam-glow via-etaam-primary to-etaam-amber-glow origin-right z-50"
      />

      {/* Floating Glass Navbar */}
      <header className="sticky top-0 z-40 px-4 sm:px-6 pt-3">
        <div className="max-w-7xl mx-auto etaam-glass rounded-2xl px-4 sm:px-6 py-3 shadow-etaam flex items-center justify-between gap-4">
          <Link href="/" className="shrink-0">
            <EtaamLogo size={40} subtitle="منصة حفظ النعمة الذكية" />
          </Link>

          <nav className="hidden md:flex items-center gap-1 text-sm font-semibold text-etaam-ink-muted">
            {[
              { href: "#how-it-works", label: "كيف تعمل" },
              { href: "#features", label: "المميزات" },
              { href: "#partners", label: "الشركاء" },
              { href: "#download", label: "التحميل" },
              { href: "#faq", label: "الأسئلة" },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="px-3.5 py-2 rounded-xl hover:bg-etaam-light/70 hover:text-etaam-primary transition-colors"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2.5">
            <ThemeToggle compact />
            <a
              href={latestRelease.available ? "/download" : "#download"}
              className="hidden sm:inline-flex etaam-btn-secondary text-xs py-2.5 px-4"
            >
              <Download className="h-3.5 w-3.5 text-etaam-primary" />
              <span>تحميل APK</span>
            </a>
            <Link
              href="/dashboard"
              className="etaam-btn-primary text-xs py-2.5 px-4"
            >
              <LayoutDashboard className="h-4 w-4" />
              <span>لوحة التحكم</span>
            </Link>
          </div>
        </div>
      </header>

      {/* HERO SECTION */}
      <section className="relative pt-10 pb-20 sm:pt-16 sm:pb-28 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center relative z-10">
          {/* Right Column (RTL): Editorial Copy & CTAs */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: EASE_OUT }}
            className="lg:col-span-6 space-y-7"
          >
            <div className="inline-flex items-center gap-2.5 rounded-full bg-etaam-surface border border-etaam-border px-3.5 py-1.5">
              <span className="inline-flex rounded-full h-2 w-2 bg-etaam-primary" />
              <span className="text-xs font-medium text-etaam-accent-text">
                مجانية بالكامل · بدون تسجيل · وضع ليلي ونهاري
              </span>
            </div>

            <h1 className="font-display text-4xl sm:text-5xl xl:text-[54px] font-bold leading-[1.3] text-etaam-ink">
              نشارك الفائض،
              <br />
              <span className="text-etaam-primary">
                ونصنع الأثر بكرامة
              </span>
            </h1>

            <p className="text-base sm:text-lg text-etaam-ink-muted leading-relaxed max-w-xl">
              منصة <strong className="text-etaam-ink">إطعام</strong> تربط فائض
              الطعام النظيف بشبكة حاويات ذكية ومبردة داخل الأحياء السكنية،
              لتصل كل وجبة طازجة إلى من يستفيد منها بكل سهولة وخصوصية وأمان
              غذائي.
            </p>

            <div className="space-y-2.5 pt-1">
              <div className="flex flex-wrap items-center gap-3.5">
                <a
                  href={latestRelease.available ? "/download" : "#download"}
                  className="etaam-btn-primary text-sm px-6 py-3.5 rounded-2xl"
                >
                  <Download className="h-4 w-4" />
                  <span>حمّل التطبيق للأندرويد</span>
                </a>
                <a
                  href="#app-preview"
                  className="etaam-btn-secondary text-sm px-6 py-3.5 rounded-2xl"
                >
                  <span>جرّب واجهة التطبيق</span>
                  <ArrowLeft className="h-4 w-4" />
                </a>
              </div>
              {latestRelease.available ? (
                <p className="text-xs text-etaam-ink-muted flex flex-wrap items-center gap-2 pr-1">
                  <span className="inline-flex h-1.5 w-1.5 rounded-full bg-etaam-good" />
                  <span className="font-semibold text-etaam-ink tabular-nums" dir="ltr">
                    v{latestRelease.latestVersion}
                  </span>
                  {latestRelease.apkSizeLabel ? (
                    <>
                      <span>·</span>
                      <span className="tabular-nums" dir="ltr">
                        {latestRelease.apkSizeLabel}
                      </span>
                    </>
                  ) : null}
                  <span>·</span>
                  <span>رابط مباشر ومحدّث تلقائياً</span>
                </p>
              ) : null}
            </div>

            {/* Trust Micro-Badges */}
            <div className="grid grid-cols-3 gap-3 pt-3 max-w-lg">
              {[
                {
                  icon: Snowflake,
                  title: "تبريد ذكي",
                  sub: "تحقق آلي للسلامة",
                  color: "text-etaam-cooling bg-etaam-cooling-light",
                },
                {
                  icon: HeartHandshake,
                  title: "كرامة تامة",
                  sub: "بلا حساب أو حرج",
                  color: "text-etaam-primary bg-etaam-light",
                },
                {
                  icon: ShieldCheck,
                  title: "موثوقية حية",
                  sub: "صلاحية محسوبة",
                  color: "text-etaam-amber bg-etaam-amber-light",
                },
              ].map((badge) => {
                const Icon = badge.icon;
                return (
                  <div
                    key={badge.title}
                    className="rounded-2xl bg-etaam-surface/85 border border-etaam-border/90 p-3 shadow-sm"
                  >
                    <div
                      className={`h-8 w-8 rounded-xl ${badge.color} flex items-center justify-center mb-2`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <p className="text-xs font-bold text-etaam-ink">
                      {badge.title}
                    </p>
                    <p className="text-[11px] text-etaam-ink-muted mt-0.5">
                      {badge.sub}
                    </p>
                  </div>
                );
              })}
            </div>
          </motion.div>

          {/* Left Column (RTL): Interactive Floating Phone Mockup */}
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.85, delay: 0.12, ease: EASE_OUT }}
            className="lg:col-span-6 relative flex items-center justify-center py-6"
          >
            {/* Floating Live Card Top-Right */}
            <div
              className="hidden sm:flex items-center gap-3 absolute -top-2 end-2 lg:end-0 z-20 etaam-glass rounded-2xl px-4 py-3 shadow-etaam"
            >
              <div className="h-10 w-10 rounded-xl bg-etaam-cooling-light text-etaam-cooling flex items-center justify-center shrink-0">
                <Snowflake className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-semibold text-etaam-ink">
                  حاوية حي حدة المبردة
                </p>
                <p className="text-[11px] text-etaam-ink-muted flex items-center gap-1.5 mt-0.5 tabular-nums">
                  <span className="h-1.5 w-1.5 rounded-full bg-etaam-primary inline-block" />
                  <span>على بُعد 350م · 4 وجبات متاحة</span>
                </p>
              </div>
            </div>

            {/* Floating Impact Card Bottom-Left */}
            <div
              className="hidden sm:flex items-center gap-3 absolute -bottom-2 start-2 lg:start-0 z-20 etaam-glass rounded-2xl px-4 py-3 shadow-etaam"
            >
              <div className="h-10 w-10 rounded-xl bg-etaam-amber-light text-etaam-amber flex items-center justify-center shrink-0">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-semibold text-etaam-ink">
                  تم حفظ <bdi dir="ltr">+12</bdi> وجبة اليوم
                </p>
                <p className="text-[11px] text-etaam-ink-muted mt-0.5">
                  في نطاق 3 كم من موقعك الحالي
                </p>
              </div>
            </div>

            {/* Smartphone Frame */}
            <div className="relative z-10 w-[300px] sm:w-[330px] rounded-[42px] bg-[#1f2124] p-3 shadow-[0_32px_70px_-20px_rgba(0,0,0,0.55)] ring-1 ring-white/10">
              <div className="mx-auto mb-2.5 h-5 w-24 rounded-full bg-black/70" />
              <div className="rounded-[32px] bg-etaam-canvas overflow-hidden border border-white/10">
                {/* Mock Mobile Top Header */}
                <div className="etaam-brand-surface p-4 pb-5 text-white relative overflow-hidden">
                  <div className="absolute inset-0 etaam-pattern-overlay opacity-70" />
                  <div className="relative z-10 flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2">
                      <img
                        src="/etaam-logo.svg?v=6"
                        alt="إطعام"
                        className="h-8 w-8 rounded-full"
                      />
                      <div>
                        <p className="text-sm font-extrabold leading-none">
                          إطعام
                        </p>
                        <p className="text-[10px] text-amber-200 mt-0.5">
                          أهلاً بك في حيّك
                        </p>
                      </div>
                    </div>
                    <div className="h-8 w-8 rounded-full bg-white/15 flex items-center justify-center">
                      <Bell className="h-4 w-4 text-amber-200" />
                    </div>
                  </div>

                  {/* Nearest Bin Mini Hero */}
                  <div className="relative z-10 rounded-2xl bg-white/12 border border-white/15 p-3 backdrop-blur-md">
                    <div className="flex items-center justify-between text-[10px] mb-1.5">
                      <span className="inline-flex items-center gap-1 rounded-full bg-sky-400/25 text-sky-100 px-2 py-0.5 font-bold">
                        <Snowflake className="h-3 w-3" />
                        حاوية مبردة 4°C
                      </span>
                      <span className="text-amber-200 font-extrabold">
                        350 م
                      </span>
                    </div>
                    <p className="text-xs font-extrabold">
                      حاوية مسجد الشعب — حي السبعين
                    </p>
                    <div className="mt-2 flex items-center justify-between text-[10px] text-indigo-100">
                      <span>3 وجبات طازجة الآن</span>
                      <span className="text-orange-300 font-bold">
                        استعراض ←
                      </span>
                    </div>
                  </div>
                </div>

                {/* Mock Meal Feed */}
                <div className="p-3.5 space-y-2.5 bg-etaam-canvas">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-xs font-extrabold text-etaam-ink">
                      طعام متاح بالقرب منك
                    </span>
                    <span className="text-[10px] font-bold text-etaam-primary bg-etaam-light px-2 py-0.5 rounded-full">
                      مباشر
                    </span>
                  </div>

                  {[
                    {
                      title: "وجبات كبسة دجاج مغلفة",
                      bin: "حاوية النور المبردة • 350م",
                      tag: "مطبوخ مبرد",
                      time: "متبقي 4 ساعات",
                      accent: "bg-etaam-cooling-light text-etaam-cooling",
                    },
                    {
                      title: "مخبوزات وفطائر طازجة",
                      bin: "حاوية حديقة الحي • 620م",
                      tag: "مخبوزات",
                      time: "متبقي 6 ساعات",
                      accent: "bg-etaam-amber-light text-etaam-amber",
                    },
                  ].map((meal) => (
                    <div
                      key={meal.title}
                      className="rounded-2xl bg-etaam-surface border border-etaam-border p-3 flex items-center gap-3 shadow-sm"
                    >
                      <div className="h-11 w-11 rounded-xl bg-etaam-light text-etaam-primary flex items-center justify-center shrink-0">
                        <UtensilsCrossed className="h-5 w-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-extrabold text-etaam-ink truncate">
                          {meal.title}
                        </p>
                        <p className="text-[10px] text-etaam-ink-muted truncate mt-0.5">
                          {meal.bin}
                        </p>
                        <div className="flex items-center gap-1.5 mt-1.5">
                          <span
                            className={`text-[9.5px] font-bold px-2 py-0.5 rounded-full ${meal.accent}`}
                          >
                            {meal.tag}
                          </span>
                          <span className="text-[9.5px] font-semibold text-etaam-primary bg-etaam-light px-2 py-0.5 rounded-full">
                            {meal.time}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}

                  {/* Mock Floating Pill Nav */}
                  <div className="pt-1">
                    <div className="rounded-full bg-[#1f2124] text-white px-4 py-2.5 flex items-center justify-around shadow-md border border-white/10">
                      <span className="text-[10px] font-bold bg-[#f0552f] text-white px-3 py-1 rounded-full">
                        الرئيسية
                      </span>
                      <MapPin className="h-4 w-4 text-white/60" />
                      <Bell className="h-4 w-4 text-white/60" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* IMPACT STATS STRIP */}
      <section id="impact" className="px-4 sm:px-6 -mt-6 relative z-20">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-60px" }}
          transition={{ duration: 0.6, ease: EASE_OUT }}
          className="max-w-6xl mx-auto etaam-brand-surface rounded-3xl p-6 sm:p-9 text-white shadow-etaam-lg relative overflow-hidden"
        >
          <div className="absolute inset-0 etaam-pattern-overlay opacity-70 pointer-events-none" />
          <div className="relative z-10 grid grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-8">
              {(impactStats.hasLiveStats
                ? [
                  {
                    label: "وجبة تم استلامها عبر المنصة",
                    target: impactStats.claimedMealsCount,
                    prefix: "",
                    suffix: "",
                    accent: "text-amber-300",
                  },
                  {
                    label: "حاوية نشطة في الشبكة",
                    target: impactStats.binsCount,
                    prefix: "",
                    suffix: "",
                    accent: "text-emerald-300",
                  },
                  {
                    label: "حاوية مبردة لحفظ الأطعمة",
                    target: impactStats.coolingBinsCount,
                    prefix: "",
                    suffix: "",
                    accent: "text-sky-300",
                  },
                  {
                    label: "شريك وموقع داعم",
                    target: impactStats.partnersCount,
                    prefix: "",
                    suffix: "",
                    accent: "text-white",
                  },
                ]
                : [
                  {
                    label: "خصوصية وكرامة بلا شروط",
                    target: 100,
                    prefix: "",
                    suffix: "%",
                    accent: "text-amber-300",
                  },
                  {
                    label: "مجاني بدون تسجيل دخول",
                    target: 0,
                    prefix: "",
                    suffix: " رسوم",
                    accent: "text-emerald-300",
                  },
                  {
                    label: "تحقق ذكي من التبريد",
                    target: 4,
                    prefix: "",
                    suffix: "°C",
                    accent: "text-sky-300",
                  },
                  {
                    label: "ثانية لنشر فائض الطعام",
                    target: 15,
                    prefix: "",
                    suffix: " ث",
                    accent: "text-white",
                  },
                ]
              ).map((stat) => (
                <div key={stat.label} className="text-center sm:text-right">
                  <p
                    className={`font-display text-3xl sm:text-4xl font-black ${stat.accent}`}
                  >
                    <AnimatedCounter
                      target={stat.target}
                      prefix={stat.prefix}
                      suffix={stat.suffix}
                    />
                  </p>
                  <p className="text-xs sm:text-sm text-emerald-100/85 mt-1.5 font-medium">
                    {stat.label}
                  </p>
                </div>
              ))}
          </div>
        </motion.div>
      </section>

      {/* HOW IT WORKS - 3 ANIMATED STEPS */}
      <section id="how-it-works" className="py-20 sm:py-28 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.55, ease: EASE_OUT }}
            className="max-w-2xl mb-14"
          >
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-etaam-accent-text bg-etaam-light px-3.5 py-1.5 rounded-full mb-3">
              <UtensilsCrossed className="h-3.5 w-3.5" />
              <span>رحلة بسيطة تناسب الجميع</span>
            </span>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-etaam-ink leading-snug">
              ثلاث خطوات فقط لتحويل الفائض إلى أثرٍ حيّ
            </h2>
            <p className="text-sm sm:text-base text-etaam-ink-muted mt-3 leading-relaxed">
              صُممت تجربة إطعام لتكون سهلة لكبار السن، الشباب، الأسر، والمطاعم
              على حد سواء — بلا تعقيد ولا خطوات زائدة.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                step: "01",
                icon: PlusCircle,
                title: "صوّر وشارك الفائض",
                desc: "حدد نوع الطعام وكميته خلال ثوانٍ، وسيتحقق التطبيق تلقائياً مما إذا كان يحتاج إلى حاوية مبردة.",
                tint: "bg-etaam-light text-etaam-primary",
              },
              {
                step: "02",
                icon: MapPin,
                title: "أودعه في أقرب حاوية",
                desc: "يرشدك التطبيق لأقرب حاوية مناسبة في حيّك. بمجرد وضع الطعام وتأكيد الإيداع يصبح متاحاً فوراً.",
                tint: "bg-etaam-cooling-light text-etaam-cooling",
              },
              {
                step: "03",
                icon: HeartHandshake,
                title: "استلام مجاني بكرامة",
                desc: "يصل تنبيه فوري للمتواجدين قرب الحاوية، ليستلم أي شخص الوجبة مجاناً بخصوصية كاملة ودون أي حرج.",
                tint: "bg-etaam-amber-light text-etaam-amber",
              },
            ].map((item, idx) => {
              const Icon = item.icon;
              return (
                <motion.div
                  key={item.step}
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-50px" }}
                  transition={{
                    duration: 0.55,
                    delay: idx * 0.12,
                    ease: EASE_OUT,
                  }}
                  whileHover={{ y: -6 }}
                  className="etaam-card p-7 relative overflow-hidden group"
                >
                  <span className="font-display text-6xl font-black text-etaam-primary/[0.06] absolute left-5 top-4 select-none">
                    {item.step}
                  </span>
                  <div
                    className={`h-12 w-12 rounded-2xl ${item.tint} flex items-center justify-center mb-5 transition-transform duration-300 group-hover:scale-110`}
                  >
                    <Icon className="h-6 w-6" />
                  </div>
                  <h3 className="font-display text-xl font-extrabold text-etaam-ink mb-2.5">
                    {item.title}
                  </h3>
                  <p className="text-sm text-etaam-ink-muted leading-relaxed">
                    {item.desc}
                  </p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* EXCLUSIVE BENTO FEATURES */}
      <section
        id="features"
        className="py-16 sm:py-24 px-4 sm:px-6 bg-etaam-soft/65 border-y border-etaam-border/70"
      >
        <div className="max-w-7xl mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-14">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-etaam-amber bg-etaam-amber-light px-3.5 py-1.5 rounded-full mb-3">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>تقنية تخدم الإنسان</span>
            </span>
            <h2 className="font-display text-3xl sm:text-4xl font-black text-etaam-ink">
              مصممة بعناية للسلامة والسهولة والجمال
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Big Feature 1 */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.55, ease: EASE_OUT }}
              className="lg:col-span-7 etaam-brand-surface rounded-3xl p-7 sm:p-9 text-white relative overflow-hidden shadow-etaam-lg"
            >
              <div className="absolute inset-0 etaam-pattern-overlay opacity-70" />
              <div className="relative z-10 flex flex-col h-full justify-between gap-6">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-400/20 border border-sky-300/25 px-3 py-1 text-xs font-bold text-sky-100 mb-4">
                    <Snowflake className="h-3.5 w-3.5" />
                    حماية غذائية ذكية
                  </span>
                  <h3 className="font-display text-2xl sm:text-3xl font-black leading-snug">
                    تحقق آلي من التبريد وصلاحية كل وجبة
                  </h3>
                  <p className="text-sm text-emerald-100/85 mt-3 max-w-lg leading-relaxed">
                    يمنع النظام تلقائياً إيداع الوجبات المطبوخة أو الألبان في
                    الحاويات العادية، ويحسب عدّاد صلاحية دقيقاً يختفي الإعلان
                    فوراً بعد انتهائه لضمان طعام صحي وآمن 100%.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-2xl bg-white/10 border border-white/15 p-4 backdrop-blur-sm">
                    <p className="text-xs text-sky-200 font-bold">
                      حاويات مبردة (4°C)
                    </p>
                    <p className="text-xs text-white/80 mt-1">
                      للمطبوخ، الألبان، والسلطات الطازجة
                    </p>
                  </div>
                  <div className="rounded-2xl bg-white/10 border border-white/15 p-4 backdrop-blur-sm">
                    <p className="text-xs text-amber-200 font-bold">
                      حاويات جافة وعادية
                    </p>
                    <p className="text-xs text-white/80 mt-1">
                      للمخبوزات، التمور، والفواكه المغلفة
                    </p>
                  </div>
                </div>
              </div>
            </motion.div>

            {/* Feature 2 */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.55, delay: 0.1, ease: EASE_OUT }}
              className="lg:col-span-5 etaam-card etaam-card-interactive p-7 flex flex-col justify-between gap-6"
            >
              <div>
                <div className="h-12 w-12 rounded-2xl bg-etaam-amber-light text-etaam-amber flex items-center justify-center mb-4">
                  <HeartHandshake className="h-6 w-6" />
                </div>
                <h3 className="font-display text-2xl font-extrabold text-etaam-ink">
                  كرامة وخصوصية بلا تسجيل
                </h3>
                <p className="text-sm text-etaam-ink-muted mt-2.5 leading-relaxed">
                  لا نطلب رقم هاتف ولا حساباً ولا إثبات حاجة. الطعام الفائض
                  مفتوح لكل من يمر بالحي للمساهمة في حفظ النعمة وتقليل الهدر
                  الغذائي.
                </p>
              </div>
              <div className="rounded-2xl bg-etaam-canvas border border-etaam-border p-4 flex items-center justify-between">
                <span className="text-xs font-bold text-etaam-ink">
                  جلسة مجهولة الهوية ومحمية
                </span>
                <CheckCircle2 className="h-5 w-5 text-etaam-glow shrink-0" />
              </div>
            </motion.div>

            {/* Feature 3 */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.55, delay: 0.15, ease: EASE_OUT }}
              className="lg:col-span-5 etaam-card etaam-card-interactive p-7 flex flex-col justify-between"
            >
              <div>
                <div className="h-12 w-12 rounded-2xl bg-etaam-cooling-light text-etaam-cooling flex items-center justify-center mb-4">
                  <Clock className="h-6 w-6" />
                </div>
                <h3 className="font-display text-xl font-extrabold text-etaam-ink">
                  تنبيهات جغرافية فورية
                </h3>
                <p className="text-sm text-etaam-ink-muted mt-2 leading-relaxed">
                  فور إيداع وجبة في حاوية قريبة ضمن نطاقك الجغرافي، يصلك إشعار
                  لطيف لتصل إليها وهي في أفضل حالتها.
                </p>
              </div>
            </motion.div>

            {/* Feature 4 */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.55, delay: 0.2, ease: EASE_OUT }}
              className="lg:col-span-7 etaam-card etaam-card-interactive p-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6"
            >
              <div className="max-w-md">
                <div className="h-12 w-12 rounded-2xl bg-etaam-light text-etaam-primary flex items-center justify-center mb-4">
                  <MapPin className="h-6 w-6" />
                </div>
                <h3 className="font-display text-xl font-extrabold text-etaam-ink">
                  خريطة حيّة وتغطية ذكية للأحياء
                </h3>
                <p className="text-sm text-etaam-ink-muted mt-2 leading-relaxed">
                  ابحث عن أي حي أو موقع، وشاهد الحاويات المتوفرة ومحتوياتها
                  الحالية مع حساب المسافة الدقيقة بالوقت الحقيقي.
                </p>
              </div>
              <div className="relative h-28 w-28 shrink-0 flex items-center justify-center self-center">
                <span className="etaam-pulse-ring absolute h-24 w-24 rounded-full bg-etaam-glow/25" />
                <span className="absolute h-16 w-16 rounded-full bg-etaam-glow/20" />
                <span className="relative h-11 w-11 rounded-2xl bg-etaam-primary text-white flex items-center justify-center shadow-etaam-glow">
                  <MapPin className="h-5 w-5" />
                </span>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* INTERACTIVE MOBILE APP PREVIEW */}
      <section id="app-preview" className="py-20 sm:py-28 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-6 space-y-6">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-etaam-accent-text bg-etaam-light px-3.5 py-1.5 rounded-full">
                <Compass className="h-3.5 w-3.5" />
                <span>تجربة التطبيق التفاعلية</span>
              </span>
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-etaam-ink leading-snug">
                واجهات عصرية متناغمة بين الموقع والتطبيق
              </h2>
              <p className="text-sm sm:text-base text-etaam-ink-muted leading-relaxed">
                تنقّل بين شاشات تطبيق إطعام لترى كيف تجتمع السلاسة والحركة
                الناعمة مع الوضوح التام لكل مستخدم.
              </p>

              {/* Animated Tabs */}
              <div className="space-y-3 pt-2">
                {PREVIEW_TABS.map((tab) => {
                  const Icon = tab.icon;
                  const isActive = tab.id === activeTab;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`relative w-full text-right rounded-2xl p-4 border transition-all duration-300 ${isActive
                        ? "border-etaam-primary/35 bg-etaam-surface shadow-etaam"
                        : "border-etaam-border/70 bg-etaam-surface/55 hover:bg-etaam-surface"
                        }`}
                    >
                      {isActive ? (
                        <motion.span
                          layoutId="activePreviewIndicator"
                          className="absolute right-0 top-3 bottom-3 w-1.5 rounded-l-full bg-etaam-glow"
                          transition={{
                            type: "spring",
                            stiffness: 380,
                            damping: 30,
                          }}
                        />
                      ) : null}
                      <div className="flex items-start gap-3.5">
                        <div
                          className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${isActive
                            ? "bg-etaam-primary text-white"
                            : "bg-etaam-soft text-etaam-ink-muted"
                            }`}
                        >
                          <Icon className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="font-display font-extrabold text-sm text-etaam-ink">
                            {tab.label} — {tab.title}
                          </p>
                          <p className="text-xs text-etaam-ink-muted mt-1 leading-relaxed">
                            {tab.desc}
                          </p>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Interactive Phone Stage */}
            <div className="lg:col-span-6 flex justify-center">
              <div className="w-full max-w-[360px] rounded-[40px] bg-[#1f2124] p-3.5 shadow-etaam-lg ring-1 ring-white/10">
                <div className="rounded-[30px] bg-etaam-canvas min-h-[430px] p-5 flex flex-col justify-between overflow-hidden">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={activePreview.id}
                      initial={{ opacity: 0, y: 16, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -12, scale: 0.98 }}
                      transition={{ duration: 0.32, ease: EASE_OUT }}
                      className="space-y-4"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold text-etaam-primary bg-etaam-light px-3 py-1 rounded-full">
                          {activePreview.label}
                        </span>
                          <span className="text-[11px] font-bold text-etaam-ink-muted tabular-nums">
                            إطعام {latestRelease.latestVersion ?? "1.0"}
                          </span>
                      </div>

                      {activePreview.id === "home" ? (
                        <div className="space-y-3">
                          <div className="etaam-brand-surface rounded-2xl p-4 text-white">
                            <p className="text-[11px] text-emerald-200">
                              أقرب حاوية إليك
                            </p>
                            <p className="font-display text-base font-extrabold mt-1">
                              حاوية جامع الرحمن المبردة — حي مذبح
                            </p>
                            <div className="mt-3 flex items-center justify-between text-xs">
                              <span className="bg-white/15 px-2.5 py-1 rounded-full">
                                5 وجبات متاحة
                              </span>
                              <span className="text-amber-200 font-bold">
                                280 متر
                              </span>
                            </div>
                          </div>
                          <div className="rounded-2xl bg-etaam-surface border border-etaam-border p-3.5 flex items-center justify-between">
                            <div>
                              <p className="text-xs font-extrabold text-etaam-ink">
                                سلة فواكه ومخبوزات طازجة
                              </p>
                              <p className="text-[11px] text-etaam-ink-muted mt-0.5">
                                صلاحية متبقية: 5 ساعات
                              </p>
                            </div>
                            <span className="h-8 w-8 rounded-xl bg-etaam-light text-etaam-primary flex items-center justify-center">
                              <ArrowLeft className="h-4 w-4" />
                            </span>
                          </div>
                        </div>
                      ) : null}

                      {activePreview.id === "map" ? (
                        <div className="rounded-2xl bg-gradient-to-br from-[#2b2d32] via-[#1f2124] to-[#181a1d] border border-white/10 h-64 relative overflow-hidden p-4">
                          <div
                            className="absolute inset-0 opacity-20"
                            style={{
                              backgroundImage:
                                "linear-gradient(to right, #ffffff22 1px, transparent 1px), linear-gradient(to bottom, #ffffff22 1px, transparent 1px)",
                              backgroundSize: "28px 28px",
                            }}
                          />
                          <motion.div
                            animate={{ scale: [1, 1.12, 1] }}
                            transition={{ duration: 2.4, repeat: Infinity }}
                            className="absolute top-12 right-12 h-10 w-10 rounded-2xl bg-sky-500 text-white flex items-center justify-center shadow-lg"
                          >
                            <Snowflake className="h-5 w-5" />
                          </motion.div>
                          <motion.div
                            animate={{ scale: [1, 1.1, 1] }}
                            transition={{
                              duration: 2.8,
                              delay: 0.5,
                              repeat: Infinity,
                            }}
                            className="absolute bottom-16 left-14 h-10 w-10 rounded-2xl bg-orange-500 text-white flex items-center justify-center shadow-lg"
                          >
                            <MapPin className="h-5 w-5" />
                          </motion.div>
                          <div className="absolute bottom-3 inset-x-3 rounded-xl bg-white/95 dark:bg-[#141824]/95 backdrop-blur border border-etaam-border px-3 py-2.5 flex items-center justify-between shadow-sm">
                            <span className="text-xs font-bold text-etaam-ink">
                              4 حاويات نشطة ضمن 5 كم
                            </span>
                            <span className="text-[11px] font-bold text-etaam-cooling">
                              2 مبردة
                            </span>
                          </div>
                        </div>
                      ) : null}

                      {activePreview.id === "publish" ? (
                        <div className="space-y-3">
                          <div className="rounded-2xl bg-etaam-surface border border-etaam-border p-4 space-y-2.5">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-bold text-etaam-ink">
                                تصنيف الطعام
                              </span>
                              <span className="text-etaam-cooling font-bold bg-etaam-cooling-light px-2.5 py-0.5 rounded-full">
                                وجبة مطبوخة (يتطلب تبريد)
                              </span>
                            </div>
                            <div className="h-2 rounded-full bg-etaam-soft overflow-hidden">
                              <motion.div
                                initial={{ width: "20%" }}
                                animate={{ width: "85%" }}
                                transition={{ duration: 0.8 }}
                                className="h-full rounded-full bg-gradient-to-l from-etaam-glow to-etaam-primary"
                              />
                            </div>
                            <p className="text-[11px] text-etaam-ink-muted">
                              تم ترشيح أقرب حاوية مبردة تلقائياً لضمان سلامة
                              الطعام.
                            </p>
                          </div>
                          <div className="rounded-2xl bg-etaam-primary text-white p-3.5 text-center text-xs font-extrabold shadow-etaam-glow">
                            <span className="inline-flex items-center gap-1.5">
                              <span>تأكيد وضع الطعام في الحاوية</span>
                              <Check className="h-3.5 w-3.5" />
                            </span>
                          </div>
                        </div>
                      ) : null}
                    </motion.div>
                  </AnimatePresence>

                  <div className="pt-4 border-t border-etaam-border flex items-center justify-between text-[11px] text-etaam-ink-muted">
                    <span>Android متاح الآن · iOS قريباً</span>
                    <span className="font-bold text-etaam-primary">
                      واجهة عربية 100%
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* PARTNERS & COMMUNITY SECTION */}
      <PartnersSection />

      {/* APK DOWNLOAD SECTION */}
      <ApkDownloadSection release={latestRelease} />

      {/* FAQ SECTION */}
      <FaqSection />

      {/* CLOSING CTA & FOOTER */}
      <footer className="px-4 sm:px-6 pb-12">
        <div className="max-w-7xl mx-auto">
          <div className="etaam-brand-surface rounded-3xl p-8 sm:p-12 text-white relative overflow-hidden shadow-etaam-lg mb-8">
            <div className="absolute inset-0 etaam-pattern-overlay opacity-70" />
            <div className="relative z-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
              <div className="max-w-xl">
                <h2 className="font-display text-2xl sm:text-3xl font-black leading-snug">
                  جاهز لإدارة شبكة الحاويات ومتابعة الأثر الحي؟
                </h2>
                <p className="text-sm text-emerald-100/85 mt-2 leading-relaxed">
                  انتقل إلى مركز إدارة إطعام لإضافة الحاويات المبردة على الخريطة
                  ومتابعة الإعلانات والبلاغات لحظياً.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <a
                  href={latestRelease.available ? "/download" : "#download"}
                  className="inline-flex items-center gap-2 rounded-2xl bg-white text-etaam-dark font-extrabold text-sm px-6 py-3.5 shadow-lg hover:bg-emerald-50 transition-all active:scale-[0.98]"
                >
                  <Download className="h-4 w-4 text-etaam-primary" />
                  <span>حمّل التطبيق للأندرويد</span>
                </a>
                <Link
                  href="/dashboard"
                  className="inline-flex items-center gap-2 rounded-2xl bg-white/12 border border-white/20 text-white font-bold text-sm px-5 py-3.5 hover:bg-white/20 transition-all"
                >
                  <LayoutDashboard className="h-4 w-4" />
                  <span>لوحة الإدارة</span>
                </Link>
              </div>
            </div>
          </div>

            <div className="rounded-3xl bg-etaam-surface border border-etaam-border p-6 sm:p-8 space-y-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-2 max-w-md">
                  <EtaamLogo size={34} subtitle="منصة حفظ النعمة الذكية" />
                  <p className="text-xs sm:text-sm text-etaam-ink-muted leading-relaxed">
                    مبادرة مجتمعية مفتوحة لربط فائض الطعام النظيف بالحاويات
                    المبردة والعادية داخل الأحياء السكنية، بكرامة وخصوصية كاملة.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-semibold text-etaam-ink-muted">
                  {[
                    { href: "#how-it-works", label: "كيف تعمل" },
                    { href: "#features", label: "المميزات" },
                    { href: "#partners", label: "الشركاء" },
                    { href: "#download", label: "تحميل APK" },
                    { href: "#faq", label: "الأسئلة الشائعة" },
                  ].map((link) => (
                    <a
                      key={link.href}
                      href={link.href}
                      className="hover:text-etaam-primary transition-colors"
                    >
                      {link.label}
                    </a>
                  ))}
                </div>

                <a
                  href={buildWhatsAppUrl(
                    "السلام عليكم، أود التواصل مع فريق منصة إطعام."
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="etaam-btn-secondary text-xs px-4 py-2.5 shrink-0 self-start md:self-center"
                >
                  <MessageCircle className="h-4 w-4 text-etaam-good" />
                  <span>واتساب:</span>
                  <span className="tabular-nums font-bold" dir="ltr">
                    {ETAAM_WHATSAPP_DISPLAY}
                  </span>
                </a>
              </div>

              <div className="pt-4 border-t border-etaam-border flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-etaam-ink-muted">
                <p>منصة إطعام (Et&apos;aam) — حفظ النعمة والتكافل بكرامة.</p>
                <Link
                  href="/login"
                  className="hover:text-etaam-primary transition-colors"
                >
                  دخول المشرفين
                </Link>
              </div>
            </div>
          </div>
      </footer>
    </div>
  );
}
