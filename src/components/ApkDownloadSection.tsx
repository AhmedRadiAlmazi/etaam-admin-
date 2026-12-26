"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  HardDrive,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Calendar,
} from "lucide-react";
import type { MobileReleaseInfo } from "@/lib/services/mobile-release.service";
import { generateQrSvg } from "@/lib/utils/qr-svg";

const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];
const DEFAULT_PUBLIC_ORIGIN = "https://etaam-admin.vercel.app";

function formatArabicDate(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  try {
    return new Intl.DateTimeFormat("ar-YE", {
      year: "numeric",
      month: "long",
      day: "numeric",
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function ApkDownloadSection({
  release,
}: {
  release: MobileReleaseInfo;
}) {
  const [downloadUrl, setDownloadUrl] = useState(
    `${DEFAULT_PUBLIC_ORIGIN}/download`
  );
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined" && window.location.origin) {
      setDownloadUrl(`${window.location.origin}/download`);
    }
  }, []);

  const qrSvg = useMemo(() => {
    try {
      return generateQrSvg(downloadUrl, {
        size: 168,
        fg: "#1D1E21",
        bg: "#FFFFFF",
        quietZone: 3,
      });
    } catch {
      return null;
    }
  }, [downloadUrl]);

  const updatedLabel = formatArabicDate(release.updatedAtIso);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(downloadUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleDownloadClick = () => {
    setDownloading(true);
    setGuideOpen(true);
    window.setTimeout(() => setDownloading(false), 2600);
  };

  return (
    <section
      id="download"
      className="px-4 sm:px-6 pb-16 sm:pb-24 scroll-mt-24"
    >
      <div className="max-w-7xl mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-60px" }}
          transition={{ duration: 0.65, ease: EASE_OUT }}
          className="etaam-card p-6 sm:p-10 relative overflow-hidden"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            {/* Right Column (RTL): Release info & actions */}
            <div className="lg:col-span-8 space-y-6">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-2 rounded-full bg-etaam-light px-3.5 py-1.5 text-xs font-bold text-etaam-accent-text">
                  <Smartphone className="h-3.5 w-3.5" />
                  <span>تطبيق الأندرويد · تحديث تلقائي</span>
                </span>
                {release.available && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-etaam-soft border border-etaam-border px-3 py-1.5 text-xs font-semibold text-etaam-ink tabular-nums">
                    <span className="h-1.5 w-1.5 rounded-full bg-etaam-good" />
                    <span>
                      v{release.latestVersion} ({release.latestBuildNumber})
                    </span>
                  </span>
                )}
              </div>

              <div className="space-y-2.5">
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-etaam-ink leading-snug">
                  حمّل أحدث نسخة من تطبيق إطعام مباشرة
                </h2>
                <p className="text-sm sm:text-base text-etaam-ink-muted leading-relaxed max-w-2xl">
                  ملف APK رسمي ومباشر يتم تحديثه تلقائياً مع كل إصدار جديد —
                  بدون حساب أو وسطاء، وبمساحة خفيفة تناسب جميع أجهزة الأندرويد.
                </p>
              </div>

              {release.available ? (
                <>
                  {/* Meta Chips */}
                  <div className="flex flex-wrap items-center gap-3 text-xs text-etaam-ink-muted">
                    {release.apkSizeLabel ? (
                      <div className="inline-flex items-center gap-1.5 rounded-xl bg-etaam-soft border border-etaam-border px-3 py-2">
                        <HardDrive className="h-3.5 w-3.5 text-etaam-primary" />
                        <span className="font-semibold text-etaam-ink tabular-nums" dir="ltr">
                          {release.apkSizeLabel}
                        </span>
                      </div>
                    ) : null}
                    {updatedLabel ? (
                      <div className="inline-flex items-center gap-1.5 rounded-xl bg-etaam-soft border border-etaam-border px-3 py-2">
                        <Calendar className="h-3.5 w-3.5 text-etaam-cooling" />
                        <span>آخر تحديث: {updatedLabel}</span>
                      </div>
                    ) : null}
                    {release.downloadCount > 0 ? (
                      <div className="inline-flex items-center gap-1.5 rounded-xl bg-etaam-soft border border-etaam-border px-3 py-2">
                        <Download className="h-3.5 w-3.5 text-etaam-amber" />
                        <span className="tabular-nums font-semibold text-etaam-ink">
                          {release.downloadCount.toLocaleString("en-US")}
                        </span>
                        <span>تحميل</span>
                      </div>
                    ) : null}
                    <div className="inline-flex items-center gap-1.5 rounded-xl bg-etaam-soft border border-etaam-border px-3 py-2">
                      <ShieldCheck className="h-3.5 w-3.5 text-etaam-good" />
                      <span>رابط مباشر وآمن (HTTPS)</span>
                    </div>
                  </div>

                  {/* Release Notes */}
                  <div className="rounded-2xl bg-etaam-soft border border-etaam-border p-4 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-etaam-accent-text">
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>ما الجديد في الإصدار {release.latestVersion}</span>
                    </div>
                    <p className="text-xs sm:text-sm text-etaam-ink leading-relaxed whitespace-pre-line">
                      {release.releaseNotesAr}
                    </p>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <a
                      href="/download"
                      onClick={handleDownloadClick}
                      className="etaam-btn-primary text-sm px-6 py-3.5 rounded-2xl"
                    >
                      {downloading ? (
                        <>
                          <Check className="h-4 w-4" />
                          <span>جاري بدء التحميل...</span>
                        </>
                      ) : (
                        <>
                          <Download className="h-4 w-4" />
                          <span>تنزيل APK الآن</span>
                          {release.apkSizeLabel ? (
                            <span
                              className="text-xs opacity-90 font-medium tabular-nums"
                              dir="ltr"
                            >
                              ({release.apkSizeLabel})
                            </span>
                          ) : null}
                        </>
                      )}
                    </a>

                    <button
                      type="button"
                      onClick={handleCopy}
                      className="etaam-btn-secondary text-sm px-5 py-3.5 rounded-2xl"
                    >
                      {copied ? (
                        <>
                          <Check className="h-4 w-4 text-etaam-good" />
                          <span>تم نسخ الرابط</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-4 w-4 text-etaam-ink-muted" />
                          <span>نسخ رابط التحميل</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setGuideOpen((v) => !v)}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-etaam-ink-muted hover:text-etaam-primary px-3 py-2 rounded-xl transition-colors"
                      aria-expanded={guideOpen}
                    >
                      <span>كيف أثبّت التطبيق؟</span>
                      <ChevronDown
                        className={`h-4 w-4 transition-transform duration-200 ${
                          guideOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                  </div>
                </>
              ) : (
                <div className="rounded-2xl bg-etaam-soft border border-etaam-border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-etaam-ink">
                      يجري تجهيز رابط أحدث نسخة الآن
                    </p>
                    <p className="text-xs text-etaam-ink-muted">
                      فور نشر الإصدار القادم سيظهر زر التحميل المباشر وحجم
                      الملف وملاحظات التحديث هنا تلقائياً.
                    </p>
                  </div>
                  <a
                    href={downloadUrl}
                    className="etaam-btn-secondary text-xs px-4 py-2.5 shrink-0"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>تحديث الحالة</span>
                  </a>
                </div>
              )}

              {/* Expandable 3-step install guide */}
              <AnimatePresence initial={false}>
                {guideOpen && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.28, ease: EASE_OUT }}
                    className="overflow-hidden"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                      {[
                        {
                          step: "1",
                          title: "نزّل ملف الـ APK",
                          desc: "اضغط زر التنزيل وانتظر اكتمال حفظ الملف في جهازك.",
                        },
                        {
                          step: "2",
                          title: "اسمح بالتثبيت",
                          desc: "افتح الملف وفعّل السماح من هذا المصدر عند الطلب.",
                        },
                        {
                          step: "3",
                          title: "افتح إطعام فوراً",
                          desc: "استعرض أقرب حاوية والوجبات المتاحة بدون تسجيل دخول.",
                        },
                      ].map((item) => (
                        <div
                          key={item.step}
                          className="rounded-2xl bg-etaam-canvas/70 border border-etaam-border p-4 space-y-1.5"
                        >
                          <div className="h-7 w-7 rounded-lg bg-etaam-primary text-white text-xs font-bold flex items-center justify-center tabular-nums">
                            {item.step}
                          </div>
                          <p className="text-xs font-bold text-etaam-ink">
                            {item.title}
                          </p>
                          <p className="text-[11px] text-etaam-ink-muted leading-relaxed">
                            {item.desc}
                          </p>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Left Column (RTL): Instant QR Card */}
            <div className="lg:col-span-4 flex flex-col items-center justify-center">
              <div className="w-full max-w-[260px] rounded-3xl bg-etaam-soft border border-etaam-border p-5 flex flex-col items-center text-center gap-3.5">
                <p className="text-xs font-bold text-etaam-ink">
                  امسح الرمز بكاميرا الجوال
                </p>
                {qrSvg ? (
                  <div
                    className="rounded-2xl bg-white p-2.5 shadow-sm border border-black/5"
                    aria-label="رمز QR لتحميل تطبيق إطعام"
                    dangerouslySetInnerHTML={{ __html: qrSvg }}
                  />
                ) : (
                  <div className="h-[188px] w-[188px] rounded-2xl bg-white border border-etaam-border flex items-center justify-center text-xs text-etaam-ink-muted">
                    /download
                  </div>
                )}
                <div className="space-y-1">
                  <p className="text-[11px] text-etaam-ink-muted">
                    يفتح رابط التحميل المباشر لآخر إصدار
                  </p>
                  <p
                    dir="ltr"
                    className="text-[11px] font-semibold text-etaam-accent-text break-all"
                  >
                    /download
                  </p>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
